use brawltome_contracts::generated::types::DesktopLobby;

const DESKTOP_V1_LOBBY_1V1: &str = include_str!("../../tests/fixtures/desktop-v1-lobby-1v1.json");
const DESKTOP_V1_LOBBY_2V2: &str = include_str!("../../tests/fixtures/desktop-v1-lobby-2v2.json");
const DESKTOP_V1_LOBBY_NO_DATA: &str =
    include_str!("../../tests/fixtures/desktop-v1-lobby-no-data.json");

#[test]
fn desktop_v1_fixtures_deserialize() {
    let lobby: DesktopLobby = serde_json::from_str(DESKTOP_V1_LOBBY_1V1).expect("1v1 lobby");
    let standing = lobby.cards[0].players[0]
        .one_vs_one
        .as_ref()
        .expect("1v1 standing");
    assert_eq!(standing.rating, 2112);
    assert_eq!(standing.peak_rating, 2240);
    assert!(lobby.cards[0].team_standing.is_none());
    assert!(!lobby.cards[0].players[0].is_refreshing);

    let lobby: DesktopLobby = serde_json::from_str(DESKTOP_V1_LOBBY_2V2).expect("2v2 lobby");
    let team_standing = lobby.cards[0]
        .team_standing
        .as_ref()
        .expect("2v2 team standing");
    assert_eq!(team_standing.rating, 1975);
    assert_eq!(lobby.cards[0].players.len(), 2);
    assert!(lobby.cards[0].players[0].region_rank.is_none());

    let lobby: DesktopLobby =
        serde_json::from_str(DESKTOP_V1_LOBBY_NO_DATA).expect("no-data lobby");
    let player = &lobby.cards[0].players[0];
    assert!(!player.known);
    assert!(player.name.is_none());
    assert!(player.one_vs_one.is_none());
    assert!(player.refreshed_at.is_none());
    assert!(player.is_refreshing);
}

#[test]
fn desktop_v1_types_accept_fields_added_later() {
    for fixture in [
        DESKTOP_V1_LOBBY_1V1,
        DESKTOP_V1_LOBBY_2V2,
        DESKTOP_V1_LOBBY_NO_DATA,
    ] {
        let mut wire: serde_json::Value = serde_json::from_str(fixture).expect("valid fixture");
        wire["addedLater"] = serde_json::json!(true);
        wire["cards"][0]["addedLater"] = serde_json::json!(true);
        wire["cards"][0]["players"][0]["addedLater"] = serde_json::json!(true);

        serde_json::from_value::<DesktopLobby>(wire).expect("lobby with fields added later");
    }
}
