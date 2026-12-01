use std::process::Command;

#[test]
fn worker_entry_reports_ready() {
    let output = Command::new(env!("CARGO_BIN_EXE_example-worker"))
        .output()
        .expect("run the packaged worker entry");
    assert!(output.status.success());
    assert_eq!(
        String::from_utf8(output.stdout).unwrap().trim_end(),
        "worker ready"
    );
}
