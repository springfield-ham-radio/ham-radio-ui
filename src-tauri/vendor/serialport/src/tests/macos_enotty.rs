use crate::posix::ioctl;
use crate::SerialPort;
use nix::errno::Errno;

#[test]
fn macos_pty_ioctl_errno_matcher() {
    assert!(ioctl::macos_pty_ioctl_errno_ignorable(Errno::ENOTTY));
    assert!(!ioctl::macos_pty_ioctl_errno_ignorable(Errno::EIO));
    assert!(!ioctl::macos_pty_ioctl_errno_ignorable(Errno::ENODEV));
}

#[test]
fn iossiospeed_raw_surfaces_enotty_on_pty_slave() {
    let mut master: libc::c_int = 0;
    let mut slave: libc::c_int = 0;
    let openpty_rc = unsafe {
        libc::openpty(
            &mut master,
            &mut slave,
            std::ptr::null_mut(),
            std::ptr::null_mut(),
            std::ptr::null_mut(),
        )
    };
    if openpty_rc != 0 {
        eprintln!("skipping iossiospeed_raw_surfaces_enotty_on_pty_slave: openpty unavailable");
        return;
    }

    let speed = 9_600 as libc::speed_t;
    let raw = ioctl::iossiospeed_raw(slave, &speed);
    eprintln!("IOSSIOSPEED raw probe on PTY slave: {raw:?}");

    let path = {
        let mut buf = [0_i8; 64];
        let rc = unsafe { libc::ttyname_r(slave, buf.as_mut_ptr(), buf.len()) };
        assert_eq!(rc, 0);
        std::ffi::CStr::from_ptr(buf.as_ptr())
            .to_string_lossy()
            .into_owned()
    };

    let mut opened = crate::new(&path, 9_600)
        .open()
        .unwrap_or_else(|error| panic!("PTY open at 9600 should succeed after ENOTTY tolerance: {error}; raw IOSSIOSPEED was {raw:?}"));

    opened
        .set_baud_rate(115_200)
        .unwrap_or_else(|error| panic!("set_baud_rate 115200 on PTY {path}: {error}"));

    unsafe {
        libc::close(master);
        libc::close(slave);
    }
}