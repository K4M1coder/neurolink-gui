use std::io;
use std::mem::size_of;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::os::windows::process::CommandExt;
use std::process::{Child, Command};
use std::ptr::null;
use windows_sys::Win32::Foundation::{
    ERROR_NO_MORE_FILES, HANDLE, INVALID_HANDLE_VALUE, WAIT_OBJECT_0, WAIT_TIMEOUT,
};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, TH32CS_SNAPTHREAD, THREADENTRY32, Thread32First, Thread32Next,
};
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JobObjectExtendedLimitInformation,
    SetInformationJobObject, TerminateJobObject,
};
use windows_sys::Win32::System::Threading::{
    CREATE_SUSPENDED, OpenThread, ResumeThread, THREAD_SUSPEND_RESUME, TerminateProcess,
    WaitForSingleObject,
};

fn checked(result: i32) -> io::Result<()> {
    if result == 0 { Err(io::Error::last_os_error()) } else { Ok(()) }
}

pub(crate) struct ProcessJob {
    handle: OwnedHandle,
}

impl ProcessJob {
    fn new() -> io::Result<Self> {
        let raw = unsafe { CreateJobObjectW(null(), null()) };
        if raw.is_null() {
            return Err(io::Error::last_os_error());
        }
        let handle = unsafe { OwnedHandle::from_raw_handle(raw) };
        let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
        limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        checked(unsafe {
            SetInformationJobObject(
                handle.as_raw_handle(), JobObjectExtendedLimitInformation,
                (&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
                size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            )
        })?;
        Ok(Self { handle })
    }

    pub(crate) fn terminate(&self, exit_code: u32) -> io::Result<()> {
        checked(unsafe { TerminateJobObject(self.handle.as_raw_handle(), exit_code) })
    }

    fn assign(&self, process: HANDLE) -> io::Result<()> {
        checked(unsafe { AssignProcessToJobObject(self.handle.as_raw_handle(), process) })
    }
}

fn resume_suspended_process(pid: u32) -> io::Result<()> {
    let snapshot = unsafe { CreateToolhelp32Snapshot(TH32CS_SNAPTHREAD, 0) };
    if snapshot == INVALID_HANDLE_VALUE {
        return Err(io::Error::last_os_error());
    }
    let snapshot = unsafe { OwnedHandle::from_raw_handle(snapshot) };
    let mut entry = THREADENTRY32 {
        dwSize: size_of::<THREADENTRY32>() as u32,
        ..Default::default()
    };
    if unsafe { Thread32First(snapshot.as_raw_handle(), &mut entry) } == 0 {
        return Err(io::Error::last_os_error());
    }
    loop {
        if entry.th32OwnerProcessID == pid {
            let thread = unsafe { OpenThread(THREAD_SUSPEND_RESUME, 0, entry.th32ThreadID) };
            if thread.is_null() {
                return Err(io::Error::last_os_error());
            }
            let thread = unsafe { OwnedHandle::from_raw_handle(thread) };
            let count = unsafe { ResumeThread(thread.as_raw_handle()) };
            if count == u32::MAX {
                return Err(io::Error::last_os_error());
            }
            if count != 1 {
                return Err(io::Error::other("unexpected initial thread suspend count"));
            }
            return Ok(());
        }
        if unsafe { Thread32Next(snapshot.as_raw_handle(), &mut entry) } == 0 {
            let error = io::Error::last_os_error();
            if error.raw_os_error() == Some(ERROR_NO_MORE_FILES as i32) {
                break;
            }
            return Err(error);
        }
    }
    Err(io::Error::new(io::ErrorKind::NotFound, "suspended process thread was not found"))
}

pub(crate) fn spawn_contained(command: &mut Command) -> io::Result<(Child, ProcessJob)> {
    let job = ProcessJob::new()?;
    command.creation_flags(CREATE_SUSPENDED);
    let mut child = command.spawn()?;
    if let Err(error) = job.assign(child.as_raw_handle()) {
        return Err(cleanup_suspended_child(&mut child, None, error));
    }
    if let Err(error) = resume_suspended_process(child.id()) {
        return Err(cleanup_suspended_child(&mut child, Some(&job), error));
    }
    Ok((child, job))
}

fn cleanup_suspended_child(child: &mut Child, job: Option<&ProcessJob>, cause: io::Error) -> io::Error {
    let process = child.as_raw_handle();
    cleanup_termination(
        cause,
        || match job { Some(job) => job.terminate(1), None => child.kill() },
        job.map(|_| || checked(unsafe { TerminateProcess(process, 1) })),
        || match unsafe { WaitForSingleObject(process, 5_000) } {
            WAIT_OBJECT_0 => Ok(()),
            WAIT_TIMEOUT => Err(io::Error::new(io::ErrorKind::TimedOut, "cleanup wait timed out")),
            _ => Err(io::Error::last_os_error()),
        },
    )
}

fn cleanup_termination(
    cause: io::Error,
    terminate: impl FnOnce() -> io::Result<()>,
    fallback: Option<impl FnOnce() -> io::Result<()>>,
    wait: impl FnOnce() -> io::Result<()>,
) -> io::Error {
    let mut message = cause.to_string();
    let terminated = match terminate() {
        Ok(()) => true,
        Err(error) => {
            message.push_str(&format!("; cleanup termination failed: {error}"));
            match fallback {
                Some(fallback) => match fallback() {
                    Ok(()) => true,
                    Err(error) => {
                        message.push_str(&format!("; cleanup root termination failed: {error}"));
                        false
                    }
                },
                None => false,
            }
        }
    };
    if terminated {
        if let Err(error) = wait() {
            message.push_str(&format!("; cleanup wait failed: {error}"));
        }
    } else {
        message.push_str("; cleanup exit unconfirmed");
    }
    io::Error::new(cause.kind(), message)
}

#[cfg(test)]
mod tests {
    use super::cleanup_termination;
    use std::io;

    #[test]
    fn failed_termination_does_not_wait_on_a_live_child() {
        let error = cleanup_termination(
            io::Error::other("startup failed"),
            || Err(io::Error::other("job terminate failed")),
            Some(|| Err(io::Error::other("root terminate failed"))),
            || panic!("must not wait when termination failed"),
        );
        assert!(error.to_string().contains("cleanup exit unconfirmed"));
        assert!(error.to_string().contains("root terminate failed"));
    }

    #[test]
    fn root_fallback_retains_bounded_wait_failure() {
        let error = cleanup_termination(
            io::Error::other("startup failed"),
            || Err(io::Error::other("job terminate failed")),
            Some(|| Ok(())),
            || Err(io::Error::new(io::ErrorKind::TimedOut, "cleanup wait timed out")),
        );
        assert!(error.to_string().contains("job terminate failed"));
        assert!(error.to_string().contains("cleanup wait timed out"));
    }
}
