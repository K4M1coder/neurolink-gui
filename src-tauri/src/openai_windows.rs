use std::ffi::{OsStr, c_void};
use std::io::Write;
use std::mem::{size_of, size_of_val};
use std::os::windows::ffi::OsStrExt;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::path::{Component, Path, Prefix};
use std::ptr::{null, null_mut};
use windows_sys::Wdk::Foundation::OBJECT_ATTRIBUTES;
use windows_sys::Wdk::Storage::FileSystem::{
    FILE_CREATE, FILE_DELETE_ON_CLOSE, FILE_DIRECTORY_FILE, FILE_NON_DIRECTORY_FILE, FILE_OPEN,
    FILE_OPEN_REPARSE_POINT, FILE_SYNCHRONOUS_IO_NONALERT, FileLinkInformation, NtCreateFile,
    NtSetInformationFile,
};
use windows_sys::Win32::Foundation::{
    GENERIC_WRITE, HANDLE, INVALID_HANDLE_VALUE, LocalFree, OBJ_CASE_INSENSITIVE, UNICODE_STRING,
};
use windows_sys::Win32::Security::Authorization::{
    ConvertSidToStringSidW, ConvertStringSecurityDescriptorToSecurityDescriptorW,
};
use windows_sys::Win32::Security::{GetTokenInformation, TOKEN_QUERY, TOKEN_USER, TokenUser};
use windows_sys::Win32::Storage::FileSystem::{
    CreateFileW, DELETE, FILE_ADD_FILE, FILE_ATTRIBUTE_NORMAL, FILE_ATTRIBUTE_REPARSE_POINT,
    FILE_ATTRIBUTE_TAG_INFO, FILE_FLAG_BACKUP_SEMANTICS, FILE_READ_ATTRIBUTES, FILE_SHARE_READ,
    FILE_SHARE_WRITE, FILE_TRAVERSE, FileAttributeTagInfo, GetFileInformationByHandleEx,
    GetDriveTypeW, GetVolumeInformationByHandleW, OPEN_EXISTING, SYNCHRONIZE,
};
use windows_sys::Win32::System::IO::IO_STATUS_BLOCK;
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};
use windows_sys::Win32::System::WindowsProgramming::DRIVE_FIXED;

struct LocalAllocation(*mut c_void);

impl Drop for LocalAllocation {
    fn drop(&mut self) {
        unsafe { LocalFree(self.0); }
    }
}

fn wide(text: &OsStr) -> Vec<u16> {
    text.encode_wide().chain(std::iter::once(0)).collect()
}

fn private_descriptor() -> Result<LocalAllocation, String> {
    let mut raw = null_mut();
    if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut raw) } == 0 {
        return Err("Cannot inspect the current Windows identity".into());
    }
    let token = unsafe { OwnedHandle::from_raw_handle(raw) };
    let mut length = 0;
    unsafe { GetTokenInformation(token.as_raw_handle(), TokenUser, null_mut(), 0, &mut length); }
    if length == 0 {
        return Err("Cannot inspect the current Windows identity".into());
    }
    let mut buffer = vec![0usize; (length as usize).div_ceil(size_of::<usize>())];
    if unsafe {
        GetTokenInformation(token.as_raw_handle(), TokenUser, buffer.as_mut_ptr().cast(), length, &mut length)
    } == 0 {
        return Err("Cannot inspect the current Windows identity".into());
    }
    let user = unsafe { &*buffer.as_ptr().cast::<TOKEN_USER>() };
    let mut sid = null_mut();
    if unsafe { ConvertSidToStringSidW(user.User.Sid, &mut sid) } == 0 {
        return Err("Cannot construct private file permissions".into());
    }
    let sid_allocation = LocalAllocation(sid.cast());
    let sid_len = unsafe { (0..).take_while(|&index| *sid.add(index) != 0).count() };
    let sid_text = String::from_utf16(unsafe { std::slice::from_raw_parts(sid, sid_len) })
        .map_err(|_| "Cannot construct private file permissions".to_string())?;
    let descriptor_text = format!("O:{sid_text}D:P(A;;FA;;;{sid_text})(A;;FA;;;SY)");
    let descriptor_wide = wide(OsStr::new(&descriptor_text));
    let mut descriptor = null_mut();
    let converted = unsafe {
        ConvertStringSecurityDescriptorToSecurityDescriptorW(
            descriptor_wide.as_ptr(), 1, &mut descriptor, null_mut(),
        )
    };
    drop(sid_allocation);
    if converted == 0 {
        return Err("Cannot construct private file permissions".into());
    }
    Ok(LocalAllocation(descriptor))
}

fn relative_open(
    parent: &OwnedHandle,
    name: &OsStr,
    access: u32,
    disposition: u32,
    options: u32,
    descriptor: *const c_void,
) -> Result<OwnedHandle, String> {
    let mut name: Vec<u16> = name.encode_wide().collect();
    let length = u16::try_from(name.len() * 2)
        .map_err(|_| "Directory component is too long".to_string())?;
    if length == 0 || name.contains(&0) {
        return Err("Invalid target directory".into());
    }
    let object_name = UNICODE_STRING { Length: length, MaximumLength: length, Buffer: name.as_mut_ptr() };
    let attributes = OBJECT_ATTRIBUTES {
        Length: size_of::<OBJECT_ATTRIBUTES>() as u32,
        RootDirectory: parent.as_raw_handle(),
        ObjectName: &object_name,
        Attributes: OBJ_CASE_INSENSITIVE,
        SecurityDescriptor: descriptor.cast(),
        SecurityQualityOfService: null(),
    };
    let mut status = IO_STATUS_BLOCK::default();
    let mut result = null_mut();
    let share = if disposition == FILE_CREATE { 0 } else { FILE_SHARE_READ | FILE_SHARE_WRITE };
    let code = unsafe {
        NtCreateFile(
            &mut result, access, &attributes, &mut status, null(), FILE_ATTRIBUTE_NORMAL,
            share, disposition, options | FILE_OPEN_REPARSE_POINT | FILE_SYNCHRONOUS_IO_NONALERT,
            null(), 0,
        )
    };
    if code < 0 {
        return Err("Cannot safely open the target directory or create its private temporary file".into());
    }
    Ok(unsafe { OwnedHandle::from_raw_handle(result) })
}

struct CheckedDirectory {
    target: OwnedHandle,
    _ancestors: Vec<OwnedHandle>,
}

fn checked_directory(path: &Path) -> Result<CheckedDirectory, String> {
    let mut components = path.components();
    let drive = match components.next() {
        Some(Component::Prefix(prefix)) => match prefix.kind() {
            Prefix::Disk(letter) => letter,
            _ => return Err("Use an absolute local drive directory without links".into()),
        },
        _ => return Err("Use an absolute local drive directory without links".into()),
    };
    if components.next() != Some(Component::RootDir) {
        return Err("Use an absolute local drive directory without links".into());
    }
    let parts: Vec<_> = components.collect();
    if parts.iter().any(|part| match part {
        Component::Normal(value) => {
            let chars: Vec<_> = value.encode_wide().collect();
            chars.contains(&(b':' as u16)) || matches!(chars.last(), Some(32 | 46))
        }
        _ => true,
    }) {
        return Err("Use an absolute local drive directory without links".into());
    }
    let root = wide(OsStr::new(&format!("{}:\\", drive as char)));
    if unsafe { GetDriveTypeW(root.as_ptr()) } != DRIVE_FIXED {
        return Err("OpenAI configuration creation requires a local NTFS directory".into());
    }
    let root_handle = unsafe {
        CreateFileW(
            root.as_ptr(), FILE_READ_ATTRIBUTES | FILE_TRAVERSE | SYNCHRONIZE,
            FILE_SHARE_READ | FILE_SHARE_WRITE, null(), OPEN_EXISTING,
            FILE_FLAG_BACKUP_SEMANTICS, null_mut(),
        )
    };
    if root_handle == INVALID_HANDLE_VALUE {
        return Err("Cannot safely open the target drive".into());
    }
    let mut current = unsafe { OwnedHandle::from_raw_handle(root_handle) };
    let mut handles = Vec::new();
    for (index, part) in parts.iter().enumerate() {
        let Component::Normal(name) = part else { unreachable!() };
        let access = FILE_READ_ATTRIBUTES | FILE_TRAVERSE | SYNCHRONIZE
            | if index + 1 == parts.len() { FILE_ADD_FILE } else { 0 };
        let next = relative_open(&current, name, access, FILE_OPEN, FILE_DIRECTORY_FILE, null())?;
        let mut info = FILE_ATTRIBUTE_TAG_INFO::default();
        if unsafe {
            GetFileInformationByHandleEx(
                next.as_raw_handle(), FileAttributeTagInfo,
                (&mut info as *mut FILE_ATTRIBUTE_TAG_INFO).cast(), size_of_val(&info) as u32,
            )
        } == 0 || info.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
            return Err("Target directory must not contain links or reparse points".into());
        }
        handles.push(current);
        current = next;
    }
    if parts.is_empty() {
        return Err("Choose a directory below the drive root".into());
    }
    let mut filesystem = [0u16; 32];
    if unsafe {
        GetVolumeInformationByHandleW(
            current.as_raw_handle(), null_mut(), 0, null_mut(), null_mut(), null_mut(),
            filesystem.as_mut_ptr(), filesystem.len() as u32,
        )
    } == 0 || !filesystem.starts_with(&[b'N' as u16, b'T' as u16, b'F' as u16, b'S' as u16, 0]) {
        return Err("OpenAI configuration creation requires a local NTFS directory".into());
    }
    Ok(CheckedDirectory { target: current, _ancestors: handles })
}

#[repr(C)]
struct LinkInformation {
    replace: u32,
    directory: HANDLE,
    name_length: u32,
    name: [u16; 4],
}

pub fn create(directory: &Path, content: &[u8]) -> Result<(), String> {
    let directory = checked_directory(directory)?;
    let descriptor = private_descriptor()?;
    let name = format!(".neurolink-{}.tmp", uuid::Uuid::new_v4());
    let handle = relative_open(
        &directory.target, OsStr::new(&name), GENERIC_WRITE | DELETE | SYNCHRONIZE,
        FILE_CREATE, FILE_NON_DIRECTORY_FILE | FILE_DELETE_ON_CLOSE, descriptor.0,
    )?;
    let mut file = std::fs::File::from(handle);
    file.write_all(content).map_err(|_| "Cannot write the private temporary configuration".to_string())?;
    file.sync_all().map_err(|_| "Cannot sync the private temporary configuration".to_string())?;
    let information = LinkInformation {
        replace: 0,
        directory: directory.target.as_raw_handle(),
        name_length: 8,
        name: [b'.' as u16, b'e' as u16, b'n' as u16, b'v' as u16],
    };
    let mut status = IO_STATUS_BLOCK::default();
    let result = unsafe {
        NtSetInformationFile(
            file.as_raw_handle(), &mut status, (&information as *const LinkInformation).cast(),
            size_of::<LinkInformation>() as u32, FileLinkInformation,
        )
    };
    if result < 0 {
        return Err("Cannot create .env; it may already exist or the filesystem may not support safe creation".into());
    }
    Ok(())
}
