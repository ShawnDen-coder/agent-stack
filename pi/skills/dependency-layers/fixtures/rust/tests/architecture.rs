use archunit::{assert_passes, project_layers};

#[test]
fn dependencies_follow_layers() {
    let rule = project_layers()
        .layer("L1").defined_by("src/foundation.rs")
        .layer("L2").defined_by("src/use_cases.rs")
        .layer("L3").defined_by("src/scenarios.rs")
        .layer("L4").defined_by("src/entry.rs")
        .where_layer("L1").may_only_depend_on_layers(&[])
        .where_layer("L2").may_only_depend_on_layers(&["L1"])
        .where_layer("L3").may_only_depend_on_layers(&["L2"])
        .where_layer("L4").may_only_depend_on_layers(&["L3"]);
    assert_passes!(rule);
}
