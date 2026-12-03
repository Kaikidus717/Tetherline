use tetherline_interface::state::{
    GUARD_SEED, MANDATE_DISC, MANDATE_SEED, MANDATE_SPACE, MANDATE_VERSION, Mandate,
};

#[test]
fn mandate_borsh_size_matches_declared_space() {
    let mut mandate = Mandate::default();
    mandate.disc = MANDATE_DISC;
    let bytes = borsh::to_vec(&mandate).expect("serialize");
    assert_eq!(bytes.len(), MANDATE_SPACE);
    assert_eq!(&bytes[..8], &MANDATE_DISC.to_le_bytes());
}

#[test]
fn constants_are_stable() {
    assert_eq!(MANDATE_VERSION, 1);
    assert_eq!(MANDATE_SEED, b"mandate");
    assert_eq!(GUARD_SEED, b"guard");
    assert_ne!(MANDATE_DISC, 0);
}
