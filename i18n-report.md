# LyricsFlow i18n Audit Report

- **Hardcoded UI strings found:** 1214
- **Base (`en-US`) keys in `main/js/i18n.js`:** 307
- **Referenced keys missing from `en-US`:** 0

## Language Coverage in `main/js/i18n.js`

| Language | Missing Keys | Empty/No-Text Keys | Total Without Text | Coverage |
| --- | ---: | ---: | ---: | ---: |
| `en-US` | 0 | 0 | 0 | 100% (307/307) |
| `ar` | 0 | 0 | 0 | 100% (307/307) |
| `es-ES` | 0 | 0 | 0 | 100% (307/307) |
| `es-MX` | 0 | 0 | 0 | 100% (307/307) |
| `pt-BR` | 0 | 0 | 0 | 100% (307/307) |
| `zh-Hans` | 0 | 0 | 0 | 100% (307/307) |
| `ja` | 0 | 0 | 0 | 100% (307/307) |
| `ko` | 0 | 0 | 0 | 100% (307/307) |
| `de` | 0 | 0 | 0 | 100% (307/307) |
| `fr` | 0 | 0 | 0 | 100% (307/307) |

## Hardcoded Text To Convert to i18n

### `404.html` (4)

- [ ] **L7** `html-text:<title>`: `LyricsFlow - Redirecting...` -> Add data-i18n="404_lyricsflow_redirecting" to <title> and define "404_lyricsflow_redirecting" in main/js/i18n.js
- [ ] **L127** `html-text:<h1>`: `Page Not Found` -> Add data-i18n="404_page_not_found" to <h1> and define "404_page_not_found" in main/js/i18n.js
- [ ] **L128** `html-text:<p>`: `The profile, song, or page you were looking for doesn't exist or has moved.` -> Add data-i18n="404_the_profile_song_or_page" to <p> and define "404_the_profile_song_or_page" in main/js/i18n.js
- [ ] **L129** `html-text:<a>`: `Back to Home` -> Add data-i18n="404_back_to_home" to <a> and define "404_back_to_home" in main/js/i18n.js

### `embed.html` (2)

- [ ] **L7** `html-text:<title>`: `LyricsFlow Embed` -> Add data-i18n="embed_lyricsflow_embed" to <title> and define "embed_lyricsflow_embed" in main/js/i18n.js
- [ ] **L415** `html-text:<div>`: `Loading…` -> Add data-i18n="embed_loading" to <div> and define "embed_loading" in main/js/i18n.js

### `index.html` (60)

- [ ] **L344** `html-attr:alt`: `LyricsFlow` -> Add data-i18n-alt="index_lyricsflow" and define "index_lyricsflow" in main/js/i18n.js
- [ ] **L442** `html-attr:title`: `Profile & Preferences` -> Add data-i18n-title="index_profile_preferences" and define "index_profile_preferences" in main/js/i18n.js
- [ ] **L444** `html-attr:alt`: `Profile` -> Add data-i18n-alt="index_profile" and define "index_profile" in main/js/i18n.js
- [ ] **L449** `html-attr:title`: `Join our Discord Community` -> Add data-i18n-title="index_join_our_discord_community" and define "index_join_our_discord_community" in main/js/i18n.js
- [ ] **L470** `html-attr:alt`: `LyricsFlow` -> Add data-i18n-alt="index_lyricsflow" and define "index_lyricsflow" in main/js/i18n.js
- [ ] **L472** `html-attr:aria-label`: `Profile` -> Add data-i18n-aria-label="index_profile" and define "index_profile" in main/js/i18n.js
- [ ] **L473** `html-attr:alt`: `Profile` -> Add data-i18n-alt="index_profile" and define "index_profile" in main/js/i18n.js
- [ ] **L496** `html-attr:title`: `Scroll Left` -> Add data-i18n-title="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L496** `html-attr:aria-label`: `Scroll Left` -> Add data-i18n-aria-label="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L497** `html-attr:title`: `Scroll Right` -> Add data-i18n-title="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L497** `html-attr:aria-label`: `Scroll Right` -> Add data-i18n-aria-label="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L513** `html-attr:title`: `Scroll Left` -> Add data-i18n-title="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L513** `html-attr:aria-label`: `Scroll Left` -> Add data-i18n-aria-label="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L514** `html-attr:title`: `Scroll Right` -> Add data-i18n-title="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L514** `html-attr:aria-label`: `Scroll Right` -> Add data-i18n-aria-label="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L536** `html-attr:title`: `Scroll Left` -> Add data-i18n-title="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L536** `html-attr:aria-label`: `Scroll Left` -> Add data-i18n-aria-label="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L537** `html-attr:title`: `Scroll Right` -> Add data-i18n-title="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L537** `html-attr:aria-label`: `Scroll Right` -> Add data-i18n-aria-label="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L548** `html-attr:title`: `Scroll Left` -> Add data-i18n-title="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L548** `html-attr:aria-label`: `Scroll Left` -> Add data-i18n-aria-label="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L549** `html-attr:title`: `Scroll Right` -> Add data-i18n-title="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L549** `html-attr:aria-label`: `Scroll Right` -> Add data-i18n-aria-label="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L560** `html-attr:title`: `Scroll Left` -> Add data-i18n-title="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L560** `html-attr:aria-label`: `Scroll Left` -> Add data-i18n-aria-label="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L561** `html-attr:title`: `Scroll Right` -> Add data-i18n-title="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L561** `html-attr:aria-label`: `Scroll Right` -> Add data-i18n-aria-label="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L572** `html-attr:title`: `Scroll Left` -> Add data-i18n-title="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L572** `html-attr:aria-label`: `Scroll Left` -> Add data-i18n-aria-label="index_scroll_left" and define "index_scroll_left" in main/js/i18n.js
- [ ] **L573** `html-attr:title`: `Scroll Right` -> Add data-i18n-title="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L573** `html-attr:aria-label`: `Scroll Right` -> Add data-i18n-aria-label="index_scroll_right" and define "index_scroll_right" in main/js/i18n.js
- [ ] **L607** `html-attr:aria-label`: `Clear Search` -> Add data-i18n-aria-label="index_clear_search" and define "index_clear_search" in main/js/i18n.js
- [ ] **L611** `html-attr:aria-label`: `Suggestions` -> Add data-i18n-aria-label="index_suggestions" and define "index_suggestions" in main/js/i18n.js
- [ ] **L613** `html-attr:aria-label`: `Search scope` -> Add data-i18n-aria-label="index_search_scope" and define "index_search_scope" in main/js/i18n.js
- [ ] **L837** `html-attr:aria-label`: `Audio File` -> Add data-i18n-aria-label="index_audio_file" and define "index_audio_file" in main/js/i18n.js
- [ ] **L855** `html-attr:aria-label`: `TTML Lyrics` -> Add data-i18n-aria-label="index_ttml_lyrics" and define "index_ttml_lyrics" in main/js/i18n.js
- [ ] **L955** `html-attr:alt`: `Album Art` -> Add data-i18n-alt="index_album_art" and define "index_album_art" in main/js/i18n.js
- [ ] **L1083** `html-attr:title`: `Current View` -> Add data-i18n-title="index_current_view" and define "index_current_view" in main/js/i18n.js
- [ ] **L1089** `html-attr:alt`: `Art` -> Add data-i18n-alt="index_art" and define "index_art" in main/js/i18n.js
- [ ] **L1134** `html-attr:aria-label`: `Close` -> Add data-i18n-aria-label="index_close" and define "index_close" in main/js/i18n.js
- [ ] **L9** `html-text:<title>`: `LyricsFlow` -> Add data-i18n="index_lyricsflow" to <title> and define "index_lyricsflow" in main/js/i18n.js
- [ ] **L446** `html-text:<span>`: `Listener` -> Add data-i18n="index_listener" to <span> and define "index_listener" in main/js/i18n.js
- [ ] **L530** `html-text:<span>`: `Artist` -> Add data-i18n="index_artist" to <span> and define "index_artist" in main/js/i18n.js
- [ ] **L876** `html-text:<span>`: `0 tracks` -> Add data-i18n="index_0_tracks" to <span> and define "index_0_tracks" in main/js/i18n.js
- [ ] **L916** `html-text:<h2>`: `Playlist Name` -> Add data-i18n="index_playlist_name" to <h2> and define "index_playlist_name" in main/js/i18n.js
- [ ] **L958** `html-text:<h2>`: `Song Name` -> Add data-i18n="index_song_name" to <h2> and define "index_song_name" in main/js/i18n.js
- [ ] **L959** `html-text:<p>`: `Artist Name` -> Add data-i18n="index_artist_name" to <p> and define "index_artist_name" in main/js/i18n.js
- [ ] **L960** `html-text:<div>`: `Lossless Master` -> Add data-i18n="index_lossless_master" to <div> and define "index_lossless_master" in main/js/i18n.js
- [ ] **L967** `html-text:<span>`: `TTML SOURCE` -> Add data-i18n="index_ttml_source" to <span> and define "index_ttml_source" in main/js/i18n.js
- [ ] **L1004** `html-text:<button>`: `Dolby Atmos (M4A)` -> Add data-i18n="index_dolby_atmos_m4a" to <button> and define "index_dolby_atmos_m4a" in main/js/i18n.js
- [ ] **L1009** `html-text:<button>`: `Dolby Atmos (M4A)` -> Add data-i18n="index_dolby_atmos_m4a" to <button> and define "index_dolby_atmos_m4a" in main/js/i18n.js
- [ ] **L1010** `html-text:<button>`: `Dolby Atmos (MP4)` -> Add data-i18n="index_dolby_atmos_mp4" to <button> and define "index_dolby_atmos_mp4" in main/js/i18n.js
- [ ] **L1011** `html-text:<button>`: `ALAC (FLAC 24-bit)` -> Add data-i18n="index_alac_flac_24_bit" to <button> and define "index_alac_flac_24_bit" in main/js/i18n.js
- [ ] **L1012** `html-text:<button>`: `ALAC (Original M4A)` -> Add data-i18n="index_alac_original_m4a" to <button> and define "index_alac_original_m4a" in main/js/i18n.js
- [x] **L1013** `html-text:<button>`: `AAC (256k M4A)` -> Add data-i18n="index_aac_256k_m4a" to <button> and define "index_aac_256k_m4a" in main/js/i18n.js
- [ ] **L1014** `html-text:<button>`: `MP3 (320kbps)` -> Add data-i18n="index_mp3_320kbps" to <button> and define "index_mp3_320kbps" in main/js/i18n.js
- [ ] **L1091** `html-text:<div>`: `Not Playing` -> Add data-i18n="index_not_playing" to <div> and define "index_not_playing" in main/js/i18n.js
- [ ] **L1092** `html-text:<div>`: `LyricsFlow` -> Add data-i18n="index_lyricsflow" to <div> and define "index_lyricsflow" in main/js/i18n.js
- [ ] **L1131** `html-text:<h4>`: `Song Title` -> Add data-i18n="index_song_title" to <h4> and define "index_song_title" in main/js/i18n.js
- [ ] **L1132** `html-text:<p>`: `Artist Name` -> Add data-i18n="index_artist_name" to <p> and define "index_artist_name" in main/js/i18n.js

### `player.html` (1)

- [ ] **L6** `html-text:<title>`: `LyricsFlow Player` -> Add data-i18n="player_lyricsflow_player" to <title> and define "player_lyricsflow_player" in main/js/i18n.js

### `privacy.html` (16)

- [ ] **L7** `html-text:<title>`: `Privacy Policy — LyricsFlow` -> Add data-i18n="privacy_privacy_policy_lyricsflow" to <title> and define "privacy_privacy_policy_lyricsflow" in main/js/i18n.js
- [ ] **L142** `html-text:<div>`: `Privacy First` -> Add data-i18n="privacy_privacy_first" to <div> and define "privacy_privacy_first" in main/js/i18n.js
- [ ] **L143** `html-text:<h1>`: `Privacy Policy` -> Add data-i18n="privacy_privacy_policy" to <h1> and define "privacy_privacy_policy" in main/js/i18n.js
- [ ] **L144** `html-text:<p>`: `Transparency regarding what information LyricsFlow processes, retains, and displays.` -> Add data-i18n="privacy_transparency_regarding_what_information_lyricsflow" to <p> and define "privacy_transparency_regarding_what_information_lyricsflow" in main/js/i18n.js
- [ ] **L147** `html-text:<h2>`: `1. Information We Collect` -> Add data-i18n="privacy_1_information_we_collect" to <h2> and define "privacy_1_information_we_collect" in main/js/i18n.js
- [ ] **L148** `html-text:<p>`: `When you sync lyrics or manage your community profile through our Discord integration:` -> Add data-i18n="privacy_when_you_sync_lyrics_or" to <p> and define "privacy_when_you_sync_lyrics_or" in main/js/i18n.js
- [ ] **L150** `html-text:<strong>`: `Public Profile Information:` -> Add data-i18n="privacy_public_profile_information" to <strong> and define "privacy_public_profile_information" in main/js/i18n.js
- [ ] **L152** `html-text:<strong>`: `Uploaded Content:` -> Add data-i18n="privacy_uploaded_content" to <strong> and define "privacy_uploaded_content" in main/js/i18n.js
- [ ] **L153** `html-text:<strong>`: `Private IDs:` -> Add data-i18n="privacy_private_ids" to <strong> and define "privacy_private_ids" in main/js/i18n.js
- [ ] **L159** `html-text:<h2>`: `2. What We Never Do` -> Add data-i18n="privacy_2_what_we_never_do" to <h2> and define "privacy_2_what_we_never_do" in main/js/i18n.js
- [ ] **L161** `html-text:<li>`: `We do not sell, rent, or monetize your personal data.` -> Add data-i18n="privacy_we_do_not_sell_rent" to <li> and define "privacy_we_do_not_sell_rent" in main/js/i18n.js
- [ ] **L162** `html-text:<li>`: `We do not track cross-site activities or store behavioral cookies.` -> Add data-i18n="privacy_we_do_not_track_cross" to <li> and define "privacy_we_do_not_track_cross" in main/js/i18n.js
- [ ] **L163** `html-text:<li>`: `We do not expose internal user IDs or account tokens in network payloads or URLs.` -> Add data-i18n="privacy_we_do_not_expose_internal" to <li> and define "privacy_we_do_not_expose_internal" in main/js/i18n.js
- [ ] **L168** `html-text:<h2>`: `3. Data Removal & Updates` -> Add data-i18n="privacy_3_data_removal_updates" to <h2> and define "privacy_3_data_removal_updates" in main/js/i18n.js
- [ ] **L169** `html-text:<p>`: `If you update your Discord username, LyricsFlow automatically routes requests to your new username slug. To request complete removal of synced lyrics or profile data, contact the project maintainers via the Discord server.` -> Add data-i18n="privacy_if_you_update_your_discord" to <p> and define "privacy_if_you_update_your_discord" in main/js/i18n.js
- [ ] **L174** `html-text:<a>`: `← Back to Player` -> Add data-i18n="privacy_back_to_player" to <a> and define "privacy_back_to_player" in main/js/i18n.js

### `security.html` (14)

- [ ] **L7** `html-text:<title>`: `Security Policy — LyricsFlow` -> Add data-i18n="security_security_policy_lyricsflow" to <title> and define "security_security_policy_lyricsflow" in main/js/i18n.js
- [ ] **L145** `html-text:<div>`: `Security Architecture` -> Add data-i18n="security_security_architecture" to <div> and define "security_security_architecture" in main/js/i18n.js
- [ ] **L146** `html-text:<h1>`: `Security Policy` -> Add data-i18n="security_security_policy" to <h1> and define "security_security_policy" in main/js/i18n.js
- [ ] **L147** `html-text:<p>`: `How LyricsFlow protects community data, restricts network perimeters, and isolates sensitive identifiers.` -> Add data-i18n="security_how_lyricsflow_protects_community_data" to <p> and define "security_how_lyricsflow_protects_community_data" in main/js/i18n.js
- [ ] **L151** `html-text:<h2>`: `1. Maximum Security CORS Boundary` -> Add data-i18n="security_1_maximum_security_cors_boundary" to <h2> and define "security_1_maximum_security_cors_boundary" in main/js/i18n.js
- [ ] **L152** `html-text:<p>`: `Cross-Origin Resource Sharing (CORS) is strictly locked down across all server endpoints. The API gateway permits origins exclusively matching verified domains:` -> Add data-i18n="security_cross_origin_resource_sharing_cors" to <p> and define "security_cross_origin_resource_sharing_cors" in main/js/i18n.js
- [ ] **L162** `html-text:<h2>`: `2. Zero User ID Leakage Architecture` -> Add data-i18n="security_2_zero_user_id_leakage" to <h2> and define "security_2_zero_user_id_leakage" in main/js/i18n.js
- [ ] **L163** `html-text:<p>`: `LyricsFlow treats third-party user identifiers (including Discord User IDs) as private system keys:` -> Add data-i18n="security_lyricsflow_treats_third_party_user" to <p> and define "security_lyricsflow_treats_third_party_user" in main/js/i18n.js
- [ ] **L165** `html-text:<li>`: `Client responses never include raw user IDs or account identifiers.` -> Add data-i18n="security_client_responses_never_include_raw" to <li> and define "security_client_responses_never_include_raw" in main/js/i18n.js
- [ ] **L168** `html-text:<li>`: `Profile metadata in transit is obscured against client network inspections.` -> Add data-i18n="security_profile_metadata_in_transit_is" to <li> and define "security_profile_metadata_in_transit_is" in main/js/i18n.js
- [ ] **L173** `html-text:<h2>`: `3. Header-Isolated Bot Authentication` -> Add data-i18n="security_3_header_isolated_bot_authentication" to <h2> and define "security_3_header_isolated_bot_authentication" in main/js/i18n.js
- [ ] **L174** `html-text:<code>`: `include_in_schema=False` -> Add data-i18n="security_include_in_schema_false" to <code> and define "security_include_in_schema_false" in main/js/i18n.js
- [ ] **L178** `html-text:<li>`: `Sensitive tokens and secrets are stored strictly within environment variables and never logged or serialized into client responses.` -> Add data-i18n="security_sensitive_tokens_and_secrets_are" to <li> and define "security_sensitive_tokens_and_secrets_are" in main/js/i18n.js
- [ ] **L183** `html-text:<a>`: `← Back to Player` -> Add data-i18n="security_back_to_player" to <a> and define "security_back_to_player" in main/js/i18n.js

### `js/aero-dialog.js` (7)

- [ ] **L22** `js-expr:||`: `Alert` -> Replace with t('aero_dialog_alert') and add "aero_dialog_alert" to main/js/i18n.js
- [ ] **L71** `js-expr:||`: `Confirm` -> Replace with t('aero_dialog_confirm') and add "aero_dialog_confirm" to main/js/i18n.js
- [ ] **L74** `js-expr:||`: `Cancel` -> Replace with t('aero_dialog_cancel') and add "aero_dialog_cancel" to main/js/i18n.js
- [ ] **L143** `js-expr:||`: `Type here...` -> Replace with t('aero_dialog_type_here') and add "aero_dialog_type_here" to main/js/i18n.js
- [ ] **L145** `js-expr:||`: `Done` -> Replace with t('aero_dialog_done') and add "aero_dialog_done" to main/js/i18n.js
- [ ] **L146** `js-expr:||`: `Cancel` -> Replace with t('aero_dialog_cancel') and add "aero_dialog_cancel" to main/js/i18n.js
- [ ] **L154** `js-expr:?`: `<p style="margin: 0; font-size: 0.95rem; line-height: 1.4; color: rgba(235, 235, 245, 0.85);">${e...` -> Replace with t('aero_dialog_p_style_margin_0_font') and add "aero_dialog_p_style_margin_0_font" to main/js/i18n.js

### `js/algorithm.js` (39)

- [ ] **L446** `js-obj-prop:subtitle`: `Artist` -> Replace with t('algorithm_artist') and add "algorithm_artist" to main/js/i18n.js
- [ ] **L1039** `js-obj-prop:description`: `Listen to at least ${eligibility.required} songs to unlock this personalized mix (${eligibility.c...` -> Replace with t('algorithm_listen_to_at_least_songs') and add "algorithm_listen_to_at_least_songs" to main/js/i18n.js
- [ ] **L1354** `js-obj-prop:reason`: `${o.streakDays}-day streak` -> Replace with t('algorithm_day_streak') and add "algorithm_day_streak" to main/js/i18n.js
- [ ] **L1368** `js-obj-prop:reason`: `Played ${d.ageDays}d ago` -> Replace with t('algorithm_played_d_ago') and add "algorithm_played_d_ago" to main/js/i18n.js
- [ ] **L1368** `js-obj-prop:badge`: `Rediscover` -> Replace with t('algorithm_rediscover') and add "algorithm_rediscover" to main/js/i18n.js
- [ ] **L1375** `js-obj-prop:title`: `2020s Essentials` -> Replace with t('algorithm_2020s_essentials') and add "algorithm_2020s_essentials" to main/js/i18n.js
- [ ] **L1376** `js-obj-prop:title`: `2010s Throwbacks` -> Replace with t('algorithm_2010s_throwbacks') and add "algorithm_2010s_throwbacks" to main/js/i18n.js
- [ ] **L1377** `js-obj-prop:title`: `2000s Classics` -> Replace with t('algorithm_2000s_classics') and add "algorithm_2000s_classics" to main/js/i18n.js
- [ ] **L1410** `js-obj-prop:reason`: `Music video by ${attr.artistName || 'your favorite'}` -> Replace with t('algorithm_music_video_by') and add "algorithm_music_video_by" to main/js/i18n.js
- [ ] **L190** `js-expr:||`: `Artist` -> Replace with t('algorithm_artist') and add "algorithm_artist" to main/js/i18n.js
- [ ] **L303** `js-expr:||`: `Album` -> Replace with t('algorithm_album') and add "algorithm_album" to main/js/i18n.js
- [ ] **L304** `js-expr:||`: `Artist` -> Replace with t('algorithm_artist') and add "algorithm_artist" to main/js/i18n.js
- [ ] **L319** `js-expr:||`: `Song` -> Replace with t('algorithm_song') and add "algorithm_song" to main/js/i18n.js
- [ ] **L320** `js-expr:||`: `Unknown Artist` -> Replace with t('algorithm_unknown_artist') and add "algorithm_unknown_artist" to main/js/i18n.js
- [ ] **L425** `js-expr:||`: `Latest Track` -> Replace with t('algorithm_latest_track') and add "algorithm_latest_track" to main/js/i18n.js
- [ ] **L426** `js-expr:||`: `Unknown Artist` -> Replace with t('algorithm_unknown_artist') and add "algorithm_unknown_artist" to main/js/i18n.js
- [ ] **L542** `js-expr:||`: `${cat.name} Station` -> Replace with t('algorithm_station') and add "algorithm_station" to main/js/i18n.js
- [ ] **L543** `js-expr:||`: `Featuring ${cat.name} & similar artists` -> Replace with t('algorithm_featuring_similar_artists') and add "algorithm_featuring_similar_artists" to main/js/i18n.js
- [ ] **L699** `js-expr:||`: `Song` -> Replace with t('algorithm_song') and add "algorithm_song" to main/js/i18n.js
- [ ] **L700** `js-expr:||`: `Artist` -> Replace with t('algorithm_artist') and add "algorithm_artist" to main/js/i18n.js
- [ ] **L701** `js-expr:||`: `Artist` -> Replace with t('algorithm_artist') and add "algorithm_artist" to main/js/i18n.js
- [ ] **L758** `js-expr:||`: `your favorites` -> Replace with t('algorithm_your_favorites') and add "algorithm_your_favorites" to main/js/i18n.js
- [ ] **L1406** `js-expr:||`: `Music Video` -> Replace with t('algorithm_music_video') and add "algorithm_music_video" to main/js/i18n.js
- [ ] **L1407** `js-expr:||`: `Artist` -> Replace with t('algorithm_artist') and add "algorithm_artist" to main/js/i18n.js
- [ ] **L1408** `js-expr:||`: `Artist` -> Replace with t('algorithm_artist') and add "algorithm_artist" to main/js/i18n.js
- [ ] **L744** `js-var:badge`: `Just Played` -> Replace with t('algorithm_just_played') and add "algorithm_just_played" to main/js/i18n.js
- [ ] **L745** `js-var:badge`: `New release` -> Replace with t('algorithm_new_release') and add "algorithm_new_release" to main/js/i18n.js
- [ ] **L746** `js-var:badge`: `Live` -> Replace with t('algorithm_live') and add "algorithm_live" to main/js/i18n.js
- [ ] **L747** `js-var:badge`: `Acoustic` -> Replace with t('algorithm_acoustic') and add "algorithm_acoustic" to main/js/i18n.js
- [ ] **L748** `js-var:badge`: `Remix` -> Replace with t('algorithm_remix') and add "algorithm_remix" to main/js/i18n.js
- [ ] **L749** `js-var:badge`: `Deep cut` -> Replace with t('algorithm_deep_cut') and add "algorithm_deep_cut" to main/js/i18n.js
- [ ] **L750** `js-var:badge`: `${ctx.matchPct}% match` -> Replace with t('algorithm_match') and add "algorithm_match" to main/js/i18n.js
- [ ] **L751** `js-var:badge`: `Dolby Atmos` -> Replace with t('algorithm_dolby_atmos') and add "algorithm_dolby_atmos" to main/js/i18n.js
- [ ] **L757** `js-var:reason`: `Because you listened to ${ctx.seedArtist}` -> Replace with t('algorithm_because_you_listened_to') and add "algorithm_because_you_listened_to" to main/js/i18n.js
- [ ] **L758** `js-var:reason`: `Same producer as ${ctx.producerSeed || 'your favorites'}` -> Replace with t('algorithm_same_producer_as') and add "algorithm_same_producer_as" to main/js/i18n.js
- [ ] **L759** `js-var:reason`: `From ${ctx.labelName}` -> Replace with t('algorithm_from') and add "algorithm_from" to main/js/i18n.js
- [ ] **L760** `js-var:reason`: `Unheard discovery` -> Replace with t('algorithm_unheard_discovery') and add "algorithm_unheard_discovery" to main/js/i18n.js
- [ ] **L761** `js-var:reason`: `Comfort favorite` -> Replace with t('algorithm_comfort_favorite') and add "algorithm_comfort_favorite" to main/js/i18n.js
- [ ] **L763** `js-var:reason`: `Matched with ${item.artist}` -> Replace with t('algorithm_matched_with') and add "algorithm_matched_with" to main/js/i18n.js

### `js/audio-player.js` (3)

- [ ] **L420** `js-obj-prop:reason`: `No active audio element` -> Replace with t('audio_player_no_active_audio_element') and add "audio_player_no_active_audio_element" to main/js/i18n.js
- [ ] **L433** `js-obj-prop:reason`: `AirPlay / Chromecast is not supported in this browser.` -> Replace with t('audio_player_airplay_chromecast_is_not_supported') and add "audio_player_airplay_chromecast_is_not_supported" to main/js/i18n.js
- [ ] **L491** `js-var:reason`: `switch` -> Replace with t('audio_player_switch') and add "audio_player_switch" to main/js/i18n.js

### `js/discovery-social.js` (4)

- [ ] **L79** `js-obj-prop:reason`: `Missing ListenBrainz token or track` -> Replace with t('discovery_social_missing_listenbrainz_token_or_track') and add "discovery_social_missing_listenbrainz_token_or_track" to main/js/i18n.js
- [ ] **L50** `js-expr:||`: `Unknown Artist` -> Replace with t('discovery_social_unknown_artist') and add "discovery_social_unknown_artist" to main/js/i18n.js
- [ ] **L52** `js-expr:||`: `Unknown` -> Replace with t('discovery_social_unknown') and add "discovery_social_unknown" to main/js/i18n.js
- [ ] **L93** `js-expr:||`: `Unknown Artist` -> Replace with t('discovery_social_unknown_artist') and add "discovery_social_unknown_artist" to main/js/i18n.js

### `js/dx-reliability.js` (8)

- [ ] **L103** `js-dialog:showToast`: `Please enter a short summary.` -> Replace with t('dx_reliability_please_enter_a_short_summary') and add "dx_reliability_please_enter_a_short_summary" to main/js/i18n.js
- [ ] **L122** `js-dialog:showToast`: `Feedback submitted (${data.id}). Thank you!` -> Replace with t('dx_reliability_feedback_submitted_thank_you') and add "dx_reliability_feedback_submitted_thank_you" to main/js/i18n.js
- [ ] **L125** `js-dialog:showToast`: `Failed to submit feedback.` -> Replace with t('dx_reliability_failed_to_submit_feedback') and add "dx_reliability_failed_to_submit_feedback" to main/js/i18n.js
- [ ] **L128** `js-dialog:showToast`: `Network error submitting feedback.` -> Replace with t('dx_reliability_network_error_submitting_feedback') and add "dx_reliability_network_error_submitting_feedback" to main/js/i18n.js
- [ ] **L81** `js-template-html`: `Report a Bug / Send Feedback` -> Replace with t('dx_reliability_report_a_bug_send_feedback') and add "dx_reliability_report_a_bug_send_feedback" to main/js/i18n.js
- [ ] **L85** `js-template-attr:placeholder`: `Short summary` -> Replace with t('dx_reliability_short_summary') and add "dx_reliability_short_summary" to main/js/i18n.js
- [ ] **L86** `js-template-attr:placeholder`: `What happened? Steps to reproduce...` -> Replace with t('dx_reliability_what_happened_steps_to_reproduce') and add "dx_reliability_what_happened_steps_to_reproduce" to main/js/i18n.js
- [ ] **L59** `js-expr:?`: `${(ctx.baseLatency * 1000).toFixed(1)}ms` -> Replace with t('dx_reliability_ms') and add "dx_reliability_ms" to main/js/i18n.js

### `js/electron-bridge.js` (7)

- [ ] **L173** `js-obj-prop:label`: `Listen on LyricsFlow` -> Replace with t('electron_bridge_listen_on_lyricsflow') and add "electron_bridge_listen_on_lyricsflow" to main/js/i18n.js
- [ ] **L174** `js-obj-prop:label`: `Play on Apple Music` -> Replace with t('electron_bridge_play_on_apple_music') and add "electron_bridge_play_on_apple_music" to main/js/i18n.js
- [ ] **L176** `js-obj-prop:label`: `Get LyricsFlow` -> Replace with t('electron_bridge_get_lyricsflow') and add "electron_bridge_get_lyricsflow" to main/js/i18n.js
- [ ] **L165** `js-expr:||`: `Unknown Artist` -> Replace with t('electron_bridge_unknown_artist') and add "electron_bridge_unknown_artist" to main/js/i18n.js
- [ ] **L207** `js-expr:||`: `Unknown Artist` -> Replace with t('electron_bridge_unknown_artist') and add "electron_bridge_unknown_artist" to main/js/i18n.js
- [ ] **L518** `js-expr:?`: `Restore` -> Replace with t('electron_bridge_restore') and add "electron_bridge_restore" to main/js/i18n.js
- [ ] **L518** `js-expr::`: `Maximize` -> Replace with t('electron_bridge_maximize') and add "electron_bridge_maximize" to main/js/i18n.js

### `js/feature-suite.js` (85)

- [ ] **L743** `js-dom:.textContent`: `Other Versions / Editions` -> Replace with t('feature_suite_other_versions_editions') and add "feature_suite_other_versions_editions" to main/js/i18n.js
- [ ] **L389** `js-dialog:showToast`: `Select a playlist first.` -> Replace with t('feature_suite_select_a_playlist_first') and add "feature_suite_select_a_playlist_first" to main/js/i18n.js
- [ ] **L391** `js-dialog:showToast`: `Exported "${pl.name}" as JSON.` -> Replace with t('feature_suite_exported_as_json') and add "feature_suite_exported_as_json" to main/js/i18n.js
- [ ] **L394** `js-dialog:showToast`: `Select a playlist first.` -> Replace with t('feature_suite_select_a_playlist_first') and add "feature_suite_select_a_playlist_first" to main/js/i18n.js
- [ ] **L402** `js-dialog:showToast`: `Exported "${pl.name}" as M3U8.` -> Replace with t('feature_suite_exported_as_m3u8') and add "feature_suite_exported_as_m3u8" to main/js/i18n.js
- [ ] **L405** `js-dialog:showToast`: `Select a playlist first.` -> Replace with t('feature_suite_select_a_playlist_first') and add "feature_suite_select_a_playlist_first" to main/js/i18n.js
- [ ] **L412** `js-dialog:showToast`: `Exported "${pl.name}" as CSV.` -> Replace with t('feature_suite_exported_as_csv') and add "feature_suite_exported_as_csv" to main/js/i18n.js
- [ ] **L428** `js-dialog:showToast`: `No tracks found to import.` -> Replace with t('feature_suite_no_tracks_found_to_import') and add "feature_suite_no_tracks_found_to_import" to main/js/i18n.js
- [ ] **L444** `js-dialog:showToast`: `Imported ${tracks.length} tracks into "${name}"!` -> Replace with t('feature_suite_imported_tracks_into') and add "feature_suite_imported_tracks_into" to main/js/i18n.js
- [ ] **L447** `js-dialog:showToast`: `Import failed: ${err?.message || err}` -> Replace with t('feature_suite_import_failed') and add "feature_suite_import_failed" to main/js/i18n.js
- [ ] **L959** `js-dialog:showToast`: `Start playing a track first to cast via AirPlay or Chromecast.` -> Replace with t('feature_suite_start_playing_a_track_first') and add "feature_suite_start_playing_a_track_first" to main/js/i18n.js
- [ ] **L170** `js-template-html`: `LyricsFlow Desktop` -> Replace with t('feature_suite_lyricsflow_desktop') and add "feature_suite_lyricsflow_desktop" to main/js/i18n.js
- [ ] **L364** `js-template-html`: `Export Playlist` -> Replace with t('feature_suite_export_playlist') and add "feature_suite_export_playlist" to main/js/i18n.js
- [ ] **L367** `js-template-html`: `No playlists found` -> Replace with t('feature_suite_no_playlists_found') and add "feature_suite_no_playlists_found" to main/js/i18n.js
- [ ] **L370** `js-template-html`: `Export JSON` -> Replace with t('feature_suite_export_json') and add "feature_suite_export_json" to main/js/i18n.js
- [ ] **L371** `js-template-html`: `Export M3U8` -> Replace with t('feature_suite_export_m3u8') and add "feature_suite_export_m3u8" to main/js/i18n.js
- [ ] **L372** `js-template-html`: `Export CSV` -> Replace with t('feature_suite_export_csv') and add "feature_suite_export_csv" to main/js/i18n.js
- [ ] **L377** `js-template-html`: `Import / Move Playlist In` -> Replace with t('feature_suite_import_move_playlist_in') and add "feature_suite_import_move_playlist_in" to main/js/i18n.js
- [ ] **L511** `js-template-html`: `Total Plays` -> Replace with t('feature_suite_total_plays') and add "feature_suite_total_plays" to main/js/i18n.js
- [ ] **L512** `js-template-html`: `Minutes Listened` -> Replace with t('feature_suite_minutes_listened') and add "feature_suite_minutes_listened" to main/js/i18n.js
- [ ] **L513** `js-template-html`: `Unique Artists` -> Replace with t('feature_suite_unique_artists') and add "feature_suite_unique_artists" to main/js/i18n.js
- [ ] **L514** `js-template-html`: `Peak Hour` -> Replace with t('feature_suite_peak_hour') and add "feature_suite_peak_hour" to main/js/i18n.js
- [ ] **L516** `js-template-html`: `Top Artists` -> Replace with t('feature_suite_top_artists') and add "feature_suite_top_artists" to main/js/i18n.js
- [ ] **L518** `js-template-html`: `Top Tracks` -> Replace with t('feature_suite_top_tracks') and add "feature_suite_top_tracks" to main/js/i18n.js
- [ ] **L521** `js-template-html`: `Recently Played` -> Replace with t('feature_suite_recently_played') and add "feature_suite_recently_played" to main/js/i18n.js
- [ ] **L582** `js-template-html`: `Custom Order` -> Replace with t('feature_suite_custom_order') and add "feature_suite_custom_order" to main/js/i18n.js
- [ ] **L583** `js-template-html`: `Title` -> Replace with t('feature_suite_title') and add "feature_suite_title" to main/js/i18n.js
- [ ] **L584** `js-template-html`: `Artist` -> Replace with t('feature_suite_artist') and add "feature_suite_artist" to main/js/i18n.js
- [ ] **L585** `js-template-html`: `Duration` -> Replace with t('feature_suite_duration') and add "feature_suite_duration" to main/js/i18n.js
- [ ] **L749** `js-template-html`: `Searching catalog editions...` -> Replace with t('feature_suite_searching_catalog_editions') and add "feature_suite_searching_catalog_editions" to main/js/i18n.js
- [ ] **L755** `js-template-html`: `No alternate editions found.` -> Replace with t('feature_suite_no_alternate_editions_found') and add "feature_suite_no_alternate_editions_found" to main/js/i18n.js
- [ ] **L777** `js-template-html`: `Failed to load editions.` -> Replace with t('feature_suite_failed_to_load_editions') and add "feature_suite_failed_to_load_editions" to main/js/i18n.js
- [ ] **L927** `js-template-html`: `Terms of Use` -> Replace with t('feature_suite_terms_of_use') and add "feature_suite_terms_of_use" to main/js/i18n.js
- [ ] **L933** `js-template-html`: `GNU Affero General Public License v3.0 (AGPL-3.0)` -> Replace with t('feature_suite_gnu_affero_general_public_license') and add "feature_suite_gnu_affero_general_public_license" to main/js/i18n.js
- [ ] **L934** `js-template-html`: `LyricsFlow is free and open-source software licensed under the AGPL-3.0. You are free to run, stu...` -> Replace with t('feature_suite_lyricsflow_is_free_and_open') and add "feature_suite_lyricsflow_is_free_and_open" to main/js/i18n.js
- [ ] **L935** `js-template-html`: `Includes components derived from` -> Replace with t('feature_suite_includes_components_derived_from') and add "feature_suite_includes_components_derived_from" to main/js/i18n.js
- [ ] **L935** `js-template-html`: `Glasmio` -> Replace with t('feature_suite_glasmio') and add "feature_suite_glasmio" to main/js/i18n.js
- [ ] **L936** `js-template-html`: `Privacy Policy` -> Replace with t('feature_suite_privacy_policy') and add "feature_suite_privacy_policy" to main/js/i18n.js
- [ ] **L937** `js-template-html`: `Your settings, local playlists, EQ presets, and listening history are stored locally on your devi...` -> Replace with t('feature_suite_your_settings_local_playlists_eq') and add "feature_suite_your_settings_local_playlists_eq" to main/js/i18n.js
- [ ] **L937** `js-template-html`: `IndexedDB` -> Replace with t('feature_suite_indexeddb') and add "feature_suite_indexeddb" to main/js/i18n.js
- [ ] **L938** `js-template-html`: `Terms of Use` -> Replace with t('feature_suite_terms_of_use') and add "feature_suite_terms_of_use" to main/js/i18n.js
- [ ] **L939** `js-template-html`: `LyricsFlow is provided "as is", without warranty of any kind. Users are responsible for complying...` -> Replace with t('feature_suite_lyricsflow_is_provided_as_is') and add "feature_suite_lyricsflow_is_provided_as_is" to main/js/i18n.js
- [ ] **L52** `js-template-attr:aria-label`: `Close` -> Replace with t('feature_suite_close') and add "feature_suite_close" to main/js/i18n.js
- [ ] **L172** `js-template-attr:aria-label`: `Dismiss banner` -> Replace with t('feature_suite_dismiss_banner') and add "feature_suite_dismiss_banner" to main/js/i18n.js
- [ ] **L189** `js-template-attr:alt`: `QR Code` -> Replace with t('feature_suite_qr_code') and add "feature_suite_qr_code" to main/js/i18n.js
- [ ] **L379** `js-template-attr:placeholder`: `New playlist name` -> Replace with t('feature_suite_new_playlist_name') and add "feature_suite_new_playlist_name" to main/js/i18n.js
- [ ] **L381** `js-template-attr:placeholder`: `Amr Diab - Tamally Maak&#10;Fairuz - Kifak Inta` -> Replace with t('feature_suite_amr_diab_tamally_maak_10') and add "feature_suite_amr_diab_tamally_maak_10" to main/js/i18n.js
- [ ] **L522** `js-template-attr:placeholder`: `Search history...` -> Replace with t('feature_suite_search_history') and add "feature_suite_search_history" to main/js/i18n.js
- [ ] **L877** `js-template-attr:placeholder`: `New profile name` -> Replace with t('feature_suite_new_profile_name') and add "feature_suite_new_profile_name" to main/js/i18n.js
- [ ] **L201** `js-obj-prop:message`: `Link copied to clipboard!` -> Replace with t('feature_suite_link_copied_to_clipboard') and add "feature_suite_link_copied_to_clipboard" to main/js/i18n.js
- [ ] **L203** `js-obj-prop:message`: `Could not copy link.` -> Replace with t('feature_suite_could_not_copy_link') and add "feature_suite_could_not_copy_link" to main/js/i18n.js
- [ ] **L262** `js-obj-prop:message`: `Resolving music link...` -> Replace with t('feature_suite_resolving_music_link') and add "feature_suite_resolving_music_link" to main/js/i18n.js
- [ ] **L276** `js-obj-prop:message`: `Could not extract track metadata from that link.` -> Replace with t('feature_suite_could_not_extract_track_metadata') and add "feature_suite_could_not_extract_track_metadata" to main/js/i18n.js
- [ ] **L626** `js-obj-prop:label`: `All Results` -> Replace with t('feature_suite_all_results') and add "feature_suite_all_results" to main/js/i18n.js
- [ ] **L627** `js-obj-prop:label`: `Clean Only` -> Replace with t('feature_suite_clean_only') and add "feature_suite_clean_only" to main/js/i18n.js
- [ ] **L628** `js-obj-prop:label`: `Explicit` -> Replace with t('feature_suite_explicit') and add "feature_suite_explicit" to main/js/i18n.js
- [ ] **L629** `js-obj-prop:label`: `Synced Lyrics` -> Replace with t('feature_suite_synced_lyrics') and add "feature_suite_synced_lyrics" to main/js/i18n.js
- [ ] **L630** `js-obj-prop:label`: `Lossless` -> Replace with t('feature_suite_lossless') and add "feature_suite_lossless" to main/js/i18n.js
- [ ] **L631** `js-obj-prop:label`: `Under 3 min` -> Replace with t('feature_suite_under_3_min') and add "feature_suite_under_3_min" to main/js/i18n.js
- [ ] **L307** `js-expr:||`: `Unknown Track` -> Replace with t('feature_suite_unknown_track') and add "feature_suite_unknown_track" to main/js/i18n.js
- [ ] **L308** `js-expr:||`: `Unknown Artist` -> Replace with t('feature_suite_unknown_artist') and add "feature_suite_unknown_artist" to main/js/i18n.js
- [ ] **L328** `js-expr::`: `Unknown Artist` -> Replace with t('feature_suite_unknown_artist') and add "feature_suite_unknown_artist" to main/js/i18n.js
- [ ] **L329** `js-expr:||`: `Unknown Track` -> Replace with t('feature_suite_unknown_track') and add "feature_suite_unknown_track" to main/js/i18n.js
- [ ] **L344** `js-expr:||`: `Unknown Track` -> Replace with t('feature_suite_unknown_track') and add "feature_suite_unknown_track" to main/js/i18n.js
- [ ] **L344** `js-expr:||`: `Unknown Artist` -> Replace with t('feature_suite_unknown_artist') and add "feature_suite_unknown_artist" to main/js/i18n.js
- [ ] **L360** `js-expr:||`: `Untitled` -> Replace with t('feature_suite_untitled') and add "feature_suite_untitled" to main/js/i18n.js
- [ ] **L367** `js-expr:||`: `<option value="">No playlists found</option>` -> Replace with t('feature_suite_option_value_no_playlists_found') and add "feature_suite_option_value_no_playlists_found" to main/js/i18n.js
- [ ] **L398** `js-expr:||`: `Unknown` -> Replace with t('feature_suite_unknown') and add "feature_suite_unknown" to main/js/i18n.js
- [ ] **L434** `js-expr:||`: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}` -> Replace with t('feature_suite_imp') and add "feature_suite_imp" to main/js/i18n.js
- [ ] **L468** `js-expr:||`: `Unknown Artist` -> Replace with t('feature_suite_unknown_artist') and add "feature_suite_unknown_artist" to main/js/i18n.js
- [ ] **L507** `js-expr::`: `<p style="opacity:0.6;font-size:0.84rem;">Play some songs to see your stats here.</p>` -> Replace with t('feature_suite_p_style_opacity_0_6') and add "feature_suite_p_style_opacity_0_6" to main/js/i18n.js
- [ ] **L540** `js-expr:||`: `<p style="opacity:0.6;font-size:0.84rem;">No matching plays.</p>` -> Replace with t('feature_suite_p_style_opacity_0_6') and add "feature_suite_p_style_opacity_0_6" to main/js/i18n.js
- [ ] **L674** `js-expr:?`: `Filters` -> Replace with t('feature_suite_filters') and add "feature_suite_filters" to main/js/i18n.js
- [ ] **L763** `js-expr:?`: `Explicit` -> Replace with t('feature_suite_explicit') and add "feature_suite_explicit" to main/js/i18n.js
- [ ] **L763** `js-expr::`: `Standard` -> Replace with t('feature_suite_standard') and add "feature_suite_standard" to main/js/i18n.js
- [ ] **L820** `js-expr:?`: `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)} MB` -> Replace with t('feature_suite_mb') and add "feature_suite_mb" to main/js/i18n.js
- [ ] **L825** `js-expr:?`: `${Math.round(((p.audioContext.baseLatency || 0) + (p.audioContext.outputLatency || 0)) * 1000)} ms` -> Replace with t('feature_suite_ms') and add "feature_suite_ms" to main/js/i18n.js
- [ ] **L827** `js-expr:?`: `${p._currentLufs.toFixed(1)} LUFS` -> Replace with t('feature_suite_lufs') and add "feature_suite_lufs" to main/js/i18n.js
- [ ] **L868** `js-expr:?`: `<span style="color:#fa2d48;font-size:0.75rem;">(Active)</span>` -> Replace with t('feature_suite_span_style_color_fa2d48_font') and add "feature_suite_span_style_color_fa2d48_font" to main/js/i18n.js
- [ ] **L870** `js-expr:?`: `<button class="lf-btn lf-prof-switch" data-name="${escapeHTML(n)}" style="padding:4px 10px;font-s...` -> Replace with t('feature_suite_button_class_lf_btn_lf') and add "feature_suite_button_class_lf_btn_lf" to main/js/i18n.js
- [ ] **L871** `js-expr:?`: `<button class="lf-btn lf-prof-del" data-name="${escapeHTML(n)}" style="padding:4px 10px;font-size...` -> Replace with t('feature_suite_button_class_lf_btn_lf') and add "feature_suite_button_class_lf_btn_lf" to main/js/i18n.js
- [ ] **L963** `js-expr:||`: `Cast unavailable.` -> Replace with t('feature_suite_cast_unavailable') and add "feature_suite_cast_unavailable" to main/js/i18n.js
- [ ] **L989** `js-expr:?`: `Performance overlay enabled` -> Replace with t('feature_suite_performance_overlay_enabled') and add "feature_suite_performance_overlay_enabled" to main/js/i18n.js
- [ ] **L989** `js-expr::`: `Performance overlay hidden` -> Replace with t('feature_suite_performance_overlay_hidden') and add "feature_suite_performance_overlay_hidden" to main/js/i18n.js
- [ ] **L182** `js-var:title`: `Share via QR Code` -> Replace with t('feature_suite_share_via_qr_code') and add "feature_suite_share_via_qr_code" to main/js/i18n.js

### `js/library-manager.js` (7)

- [ ] **L50** `js-expr:||`: `Unknown Song` -> Replace with t('library_manager_unknown_song') and add "library_manager_unknown_song" to main/js/i18n.js
- [ ] **L51** `js-expr:||`: `Unknown Artist` -> Replace with t('library_manager_unknown_artist') and add "library_manager_unknown_artist" to main/js/i18n.js
- [ ] **L87** `js-expr:||`: `Album` -> Replace with t('library_manager_album') and add "library_manager_album" to main/js/i18n.js
- [ ] **L88** `js-expr:||`: `Artist` -> Replace with t('library_manager_artist') and add "library_manager_artist" to main/js/i18n.js
- [ ] **L124** `js-expr:||`: `Artist` -> Replace with t('library_manager_artist') and add "library_manager_artist" to main/js/i18n.js
- [ ] **L126** `js-expr:||`: `Music` -> Replace with t('library_manager_music') and add "library_manager_music" to main/js/i18n.js
- [ ] **L183** `js-expr:||`: `Untitled` -> Replace with t('library_manager_untitled') and add "library_manager_untitled" to main/js/i18n.js

### `js/liquid-tabbar-init.js` (6)

- [ ] **L38** `js-obj-prop:label`: `Home` -> Replace with t('liquid_tabbar_init_home') and add "liquid_tabbar_init_home" to main/js/i18n.js
- [ ] **L39** `js-obj-prop:label`: `New` -> Replace with t('liquid_tabbar_init_new') and add "liquid_tabbar_init_new" to main/js/i18n.js
- [ ] **L40** `js-obj-prop:label`: `Download` -> Replace with t('liquid_tabbar_init_download') and add "liquid_tabbar_init_download" to main/js/i18n.js
- [ ] **L41** `js-obj-prop:label`: `Library` -> Replace with t('liquid_tabbar_init_library') and add "liquid_tabbar_init_library" to main/js/i18n.js
- [ ] **L51** `js-obj-prop:label`: `Search` -> Replace with t('liquid_tabbar_init_search') and add "liquid_tabbar_init_search" to main/js/i18n.js
- [ ] **L92** `js-expr:||`: `Full (All Buttons & Elements)` -> Replace with t('liquid_tabbar_init_full_all_buttons_elements') and add "liquid_tabbar_init_full_all_buttons_elements" to main/js/i18n.js

### `js/local-library.js` (12)

- [ ] **L229** `js-dom:.textContent`: `Saving...` -> Replace with t('local_library_saving') and add "local_library_saving" to main/js/i18n.js
- [ ] **L244** `js-dom:.textContent`: `Save Tags` -> Replace with t('local_library_save_tags') and add "local_library_save_tags" to main/js/i18n.js
- [ ] **L112** `js-dialog:showToast`: `Local folder import requires the LyricsFlow desktop app.` -> Replace with t('local_library_local_folder_import_requires_the') and add "local_library_local_folder_import_requires_the" to main/js/i18n.js
- [ ] **L119** `js-dialog:showToast`: `Scanning ${folderPath}...` -> Replace with t('local_library_scanning') and add "local_library_scanning" to main/js/i18n.js
- [ ] **L138** `js-dialog:showToast`: `Imported ${imported.length} local track(s).` -> Replace with t('local_library_imported_local_track_s') and add "local_library_imported_local_track_s" to main/js/i18n.js
- [ ] **L157** `js-dialog:showToast`: `Auto-indexed local track: ${track.title}` -> Replace with t('local_library_auto_indexed_local_track') and add "local_library_auto_indexed_local_track" to main/js/i18n.js
- [ ] **L180** `js-dialog:showToast`: `Tag editing requires the LyricsFlow desktop app.` -> Replace with t('local_library_tag_editing_requires_the_lyricsflow') and add "local_library_tag_editing_requires_the_lyricsflow" to main/js/i18n.js
- [ ] **L185** `js-dialog:showToast`: `Only local audio files can be tag-edited.` -> Replace with t('local_library_only_local_audio_files_can') and add "local_library_only_local_audio_files_can" to main/js/i18n.js
- [ ] **L240** `js-dialog:showToast`: `Saved tags to audio file.` -> Replace with t('local_library_saved_tags_to_audio_file') and add "local_library_saved_tags_to_audio_file" to main/js/i18n.js
- [ ] **L92** `js-expr:||`: `Local Library` -> Replace with t('local_library_local_library') and add "local_library_local_library" to main/js/i18n.js
- [ ] **L122** `js-expr:||`: `Failed to scan folder` -> Replace with t('local_library_failed_to_scan_folder') and add "local_library_failed_to_scan_folder" to main/js/i18n.js
- [ ] **L243** `js-expr:||`: `Failed to write tags` -> Replace with t('local_library_failed_to_write_tags') and add "local_library_failed_to_write_tags" to main/js/i18n.js

### `js/lyrics-applyer.js` (4)

- [ ] **L1343** `js-dom:.textContent`: `Written by:` -> Replace with t('lyrics_applyer_written_by') and add "lyrics_applyer_written_by" to main/js/i18n.js
- [ ] **L1350** `js-dom:.textContent`: `Automatically created Pronunciation` -> Replace with t('lyrics_applyer_automatically_created_pronunciation') and add "lyrics_applyer_automatically_created_pronunciation" to main/js/i18n.js
- [ ] **L1374** `js-dom:.textContent`: `These lyrics have been provided by our community` -> Replace with t('lyrics_applyer_these_lyrics_have_been_provided') and add "lyrics_applyer_these_lyrics_have_been_provided" to main/js/i18n.js
- [ ] **L1389** `js-dom:.textContent`: `Made and Uploaded by` -> Replace with t('lyrics_applyer_made_and_uploaded_by') and add "lyrics_applyer_made_and_uploaded_by" to main/js/i18n.js

### `js/lyrics-cache-tools.js` (5)

- [ ] **L16** `js-obj-prop:message`: `Lyrics for "${songName}" removed from persistent caches.` -> Replace with t('lyrics_cache_tools_lyrics_for_removed_from_persistent') and add "lyrics_cache_tools_lyrics_for_removed_from_persistent" to main/js/i18n.js
- [ ] **L20** `js-obj-prop:message`: `Failed to remove lyrics cache.` -> Replace with t('lyrics_cache_tools_failed_to_remove_lyrics_cache') and add "lyrics_cache_tools_failed_to_remove_lyrics_cache" to main/js/i18n.js
- [ ] **L30** `js-obj-prop:message`: `Lyrics cache destroyed successfully.` -> Replace with t('lyrics_cache_tools_lyrics_cache_destroyed_successfully') and add "lyrics_cache_tools_lyrics_cache_destroyed_successfully" to main/js/i18n.js
- [ ] **L34** `js-obj-prop:message`: `Failed to destroy Lyrics Cache.` -> Replace with t('lyrics_cache_tools_failed_to_destroy_lyrics_cache') and add "lyrics_cache_tools_failed_to_destroy_lyrics_cache" to main/js/i18n.js
- [ ] **L43** `js-obj-prop:message`: `Lyrics cleared from internal state.` -> Replace with t('lyrics_cache_tools_lyrics_cleared_from_internal_state') and add "lyrics_cache_tools_lyrics_cleared_from_internal_state" to main/js/i18n.js

### `js/network-utils.js` (2)

- [ ] **L70** `js-expr:||`: `Unknown Error` -> Replace with t('network_utils_unknown_error') and add "network_utils_unknown_error" to main/js/i18n.js
- [ ] **L121** `js-expr::`: `and all proxies` -> Replace with t('network_utils_and_all_proxies') and add "network_utils_and_all_proxies" to main/js/i18n.js

### `js/preview-player.js` (45)

- [ ] **L614** `js-dom:.textContent`: `Play a song to see lyrics` -> Replace with t('preview_player_play_a_song_to_see') and add "preview_player_play_a_song_to_see" to main/js/i18n.js
- [ ] **L621** `js-dom:.textContent`: `Loading lyrics…` -> Replace with t('preview_player_loading_lyrics') and add "preview_player_loading_lyrics" to main/js/i18n.js
- [ ] **L708** `js-dom:.textContent`: `No lyrics available for this track.` -> Replace with t('preview_player_no_lyrics_available_for_this') and add "preview_player_no_lyrics_available_for_this" to main/js/i18n.js
- [ ] **L718** `js-dom:.textContent`: `Could not load lyrics.` -> Replace with t('preview_player_could_not_load_lyrics') and add "preview_player_could_not_load_lyrics" to main/js/i18n.js
- [ ] **L1263** `js-dom:.textContent`: `Not Playing` -> Replace with t('preview_player_not_playing') and add "preview_player_not_playing" to main/js/i18n.js
- [ ] **L1264** `js-dom:.textContent`: `Select a song or album` -> Replace with t('preview_player_select_a_song_or_album') and add "preview_player_select_a_song_or_album" to main/js/i18n.js
- [ ] **L1028** `js-dialog:showToast`: `AirPlay / Output selection` -> Replace with t('preview_player_airplay_output_selection') and add "preview_player_airplay_output_selection" to main/js/i18n.js
- [ ] **L347** `js-template-attr:title`: `Shuffle` -> Replace with t('preview_player_shuffle') and add "preview_player_shuffle" to main/js/i18n.js
- [ ] **L350** `js-template-attr:title`: `Previous` -> Replace with t('preview_player_previous') and add "preview_player_previous" to main/js/i18n.js
- [ ] **L356** `js-template-attr:title`: `Next` -> Replace with t('preview_player_next') and add "preview_player_next" to main/js/i18n.js
- [ ] **L359** `js-template-attr:title`: `Repeat` -> Replace with t('preview_player_repeat') and add "preview_player_repeat" to main/js/i18n.js
- [ ] **L360** `js-template-attr:alt`: `Repeat` -> Replace with t('preview_player_repeat') and add "preview_player_repeat" to main/js/i18n.js
- [ ] **L365** `js-template-attr:title`: `LyricsFlow` -> Replace with t('preview_player_lyricsflow') and add "preview_player_lyricsflow" to main/js/i18n.js
- [ ] **L372** `js-template-attr:alt`: `Cover` -> Replace with t('preview_player_cover') and add "preview_player_cover" to main/js/i18n.js
- [ ] **L373** `js-template-attr:aria-label`: `Open Full Screen Player` -> Replace with t('preview_player_open_full_screen_player') and add "preview_player_open_full_screen_player" to main/js/i18n.js
- [ ] **L390** `js-template-attr:title`: `Dolby Atmos` -> Replace with t('preview_player_dolby_atmos') and add "preview_player_dolby_atmos" to main/js/i18n.js
- [ ] **L395** `js-template-attr:title`: `More Options` -> Replace with t('preview_player_more_options') and add "preview_player_more_options" to main/js/i18n.js
- [ ] **L398** `js-template-attr:title`: `Lyrics` -> Replace with t('preview_player_lyrics') and add "preview_player_lyrics" to main/js/i18n.js
- [ ] **L401** `js-template-attr:title`: `Playing Next` -> Replace with t('preview_player_playing_next') and add "preview_player_playing_next" to main/js/i18n.js
- [ ] **L401** `js-template-attr:aria-label`: `Queue` -> Replace with t('preview_player_queue') and add "preview_player_queue" to main/js/i18n.js
- [ ] **L404** `js-template-attr:title`: `AirPlay` -> Replace with t('preview_player_airplay') and add "preview_player_airplay" to main/js/i18n.js
- [ ] **L405** `js-template-attr:alt`: `AirPlay` -> Replace with t('preview_player_airplay') and add "preview_player_airplay" to main/js/i18n.js
- [ ] **L408** `js-template-attr:title`: `Volume` -> Replace with t('preview_player_volume') and add "preview_player_volume" to main/js/i18n.js
- [ ] **L411** `js-template-attr:aria-label`: `Volume slider` -> Replace with t('preview_player_volume_slider') and add "preview_player_volume_slider" to main/js/i18n.js
- [ ] **L842** `js-template-attr:aria-label`: `Lyrics` -> Replace with t('preview_player_lyrics') and add "preview_player_lyrics" to main/js/i18n.js
- [ ] **L482** `js-expr:||`: `Track` -> Replace with t('preview_player_track') and add "preview_player_track" to main/js/i18n.js
- [ ] **L483** `js-expr:||`: `Artist` -> Replace with t('preview_player_artist') and add "preview_player_artist" to main/js/i18n.js
- [ ] **L600** `js-expr:||`: `Track` -> Replace with t('preview_player_track') and add "preview_player_track" to main/js/i18n.js
- [ ] **L1231** `js-expr:||`: `Track` -> Replace with t('preview_player_track') and add "preview_player_track" to main/js/i18n.js
- [ ] **L1232** `js-expr:||`: `Artist` -> Replace with t('preview_player_artist') and add "preview_player_artist" to main/js/i18n.js
- [ ] **L1425** `js-expr:return`: `Dolby Atmos` -> Replace with t('preview_player_dolby_atmos') and add "preview_player_dolby_atmos" to main/js/i18n.js
- [ ] **L1427** `js-expr:?`: `ALAC • 24-bit • 192.0kHz` -> Replace with t('preview_player_alac_24_bit_192_0khz') and add "preview_player_alac_24_bit_192_0khz" to main/js/i18n.js
- [ ] **L1427** `js-expr::`: `ALAC • 24-bit • 48.0kHz` -> Replace with t('preview_player_alac_24_bit_48_0khz') and add "preview_player_alac_24_bit_48_0khz" to main/js/i18n.js
- [ ] **L1429** `js-expr:return`: `AAC • 16-bit • 44.1kHz` -> Replace with t('preview_player_aac_16_bit_44_1khz') and add "preview_player_aac_16_bit_44_1khz" to main/js/i18n.js
- [ ] **L1439** `js-expr:||`: `Track` -> Replace with t('preview_player_track') and add "preview_player_track" to main/js/i18n.js
- [ ] **L1440** `js-expr:||`: `Artist` -> Replace with t('preview_player_artist') and add "preview_player_artist" to main/js/i18n.js
- [ ] **L1527** `js-expr:||`: `Album` -> Replace with t('preview_player_album') and add "preview_player_album" to main/js/i18n.js
- [ ] **L1542** `js-expr:||`: `Unknown Track` -> Replace with t('preview_player_unknown_track') and add "preview_player_unknown_track" to main/js/i18n.js
- [ ] **L1555** `js-expr:||`: `Unknown Track` -> Replace with t('preview_player_unknown_track') and add "preview_player_unknown_track" to main/js/i18n.js
- [ ] **L1598** `js-expr:||`: `Select a song or album` -> Replace with t('preview_player_select_a_song_or_album') and add "preview_player_select_a_song_or_album" to main/js/i18n.js
- [ ] **L1671** `js-expr:||`: `Track` -> Replace with t('preview_player_track') and add "preview_player_track" to main/js/i18n.js
- [ ] **L1720** `js-expr:||`: `Track` -> Replace with t('preview_player_track') and add "preview_player_track" to main/js/i18n.js
- [ ] **L1721** `js-expr:||`: `Artist` -> Replace with t('preview_player_artist') and add "preview_player_artist" to main/js/i18n.js
- [ ] **L1822** `js-expr:||`: `Local Audio` -> Replace with t('preview_player_local_audio') and add "preview_player_local_audio" to main/js/i18n.js
- [ ] **L1622** `js-var:reason`: `switch` -> Replace with t('preview_player_switch') and add "preview_player_switch" to main/js/i18n.js

### `js/router.js` (4)

- [ ] **L64** `js-expr:||`: `Unknown Artist` -> Replace with t('router_unknown_artist') and add "router_unknown_artist" to main/js/i18n.js
- [ ] **L105** `js-expr:||`: `Track` -> Replace with t('router_track') and add "router_track" to main/js/i18n.js
- [ ] **L106** `js-expr:||`: `Unknown Artist` -> Replace with t('router_unknown_artist') and add "router_unknown_artist" to main/js/i18n.js
- [ ] **L362** `js-expr:||`: `Unknown Artist` -> Replace with t('router_unknown_artist') and add "router_unknown_artist" to main/js/i18n.js

### `js/settings-manager.js` (16)

- [ ] **L8** `js-obj-prop:label`: `LyricsFlow Community` -> Replace with t('settings_manager_lyricsflow_community') and add "settings_manager_lyricsflow_community" to main/js/i18n.js
- [ ] **L9** `js-obj-prop:description`: `Lyrics contributed and synced by our Discord community.` -> Replace with t('settings_manager_lyrics_contributed_and_synced_by') and add "settings_manager_lyrics_contributed_and_synced_by" to main/js/i18n.js
- [ ] **L13** `js-obj-prop:label`: `LyricsPlus` -> Replace with t('settings_manager_lyricsplus') and add "settings_manager_lyricsplus" to main/js/i18n.js
- [ ] **L14** `js-obj-prop:description`: `High-quality database with community support.` -> Replace with t('settings_manager_high_quality_database_with_community') and add "settings_manager_high_quality_database_with_community" to main/js/i18n.js
- [ ] **L18** `js-obj-prop:label`: `Apple Music` -> Replace with t('settings_manager_apple_music') and add "settings_manager_apple_music" to main/js/i18n.js
- [ ] **L19** `js-obj-prop:description`: `Premium animated and time-synced lyrics.` -> Replace with t('settings_manager_premium_animated_and_time_synced') and add "settings_manager_premium_animated_and_time_synced" to main/js/i18n.js
- [ ] **L23** `js-obj-prop:label`: `Better Lyrics` -> Replace with t('settings_manager_better_lyrics') and add "settings_manager_better_lyrics" to main/js/i18n.js
- [ ] **L24** `js-obj-prop:description`: `High accuracy syllable and line-synced lyrics provider.` -> Replace with t('settings_manager_high_accuracy_syllable_and_line') and add "settings_manager_high_accuracy_syllable_and_line" to main/js/i18n.js
- [ ] **L28** `js-obj-prop:label`: `Musixmatch` -> Replace with t('settings_manager_musixmatch') and add "settings_manager_musixmatch" to main/js/i18n.js
- [ ] **L29** `js-obj-prop:description`: `Extensive database with word-sync support.` -> Replace with t('settings_manager_extensive_database_with_word_sync') and add "settings_manager_extensive_database_with_word_sync" to main/js/i18n.js
- [ ] **L33** `js-obj-prop:label`: `NetEase Cloud Music` -> Replace with t('settings_manager_netease_cloud_music') and add "settings_manager_netease_cloud_music" to main/js/i18n.js
- [ ] **L34** `js-obj-prop:description`: `Great for regional and international tracks.` -> Replace with t('settings_manager_great_for_regional_and_international') and add "settings_manager_great_for_regional_and_international" to main/js/i18n.js
- [ ] **L38** `js-obj-prop:label`: `LRCLIB` -> Replace with t('settings_manager_lrclib') and add "settings_manager_lrclib" to main/js/i18n.js
- [ ] **L39** `js-obj-prop:description`: `Simple, open-source synced lyrics community.` -> Replace with t('settings_manager_simple_open_source_synced_lyrics') and add "settings_manager_simple_open_source_synced_lyrics" to main/js/i18n.js
- [ ] **L43** `js-obj-prop:label`: `Genius` -> Replace with t('settings_manager_genius') and add "settings_manager_genius" to main/js/i18n.js
- [ ] **L44** `js-obj-prop:description`: `Unsynced crowd-sourced meanings and lyrics.` -> Replace with t('settings_manager_unsynced_crowd_sourced_meanings_and') and add "settings_manager_unsynced_crowd_sourced_meanings_and" to main/js/i18n.js

### `js/settings-ui.js` (78)

- [ ] **L467** `js-dom:.textContent`: `AirPlay / Cast` -> Replace with t('settings_ui_airplay_cast') and add "settings_ui_airplay_cast" to main/js/i18n.js
- [ ] **L501** `js-dom:.textContent`: `Save` -> Replace with t('settings_ui_save') and add "settings_ui_save" to main/js/i18n.js
- [ ] **L665** `js-dom:.textContent`: `Manage Provider Order` -> Replace with t('settings_ui_manage_provider_order') and add "settings_ui_manage_provider_order" to main/js/i18n.js
- [ ] **L771** `js-dom:.textContent`: `📚 How do I make an extension?` -> Replace with t('settings_ui_how_do_i_make_an') and add "settings_ui_how_do_i_make_an" to main/js/i18n.js
- [ ] **L908** `js-dom:.textContent`: `Export Word-Sync TTML` -> Replace with t('settings_ui_export_word_sync_ttml') and add "settings_ui_export_word_sync_ttml" to main/js/i18n.js
- [ ] **L914** `js-dom:.textContent`: `Start Video Render` -> Replace with t('settings_ui_start_video_render') and add "settings_ui_start_video_render" to main/js/i18n.js
- [ ] **L972** `js-dom:.textContent`: `Processing...` -> Replace with t('settings_ui_processing') and add "settings_ui_processing" to main/js/i18n.js
- [ ] **L1018** `js-dom:.textContent`: `✓ Exported!` -> Replace with t('settings_ui_exported') and add "settings_ui_exported" to main/js/i18n.js
- [ ] **L1207** `js-dom:.textContent`: `Loaded file: ${file.name}` -> Replace with t('settings_ui_loaded_file') and add "settings_ui_loaded_file" to main/js/i18n.js
- [ ] **L1214** `js-dom:.textContent`: `Please enter TTML content first!` -> Replace with t('settings_ui_please_enter_ttml_content_first') and add "settings_ui_please_enter_ttml_content_first" to main/js/i18n.js
- [ ] **L1219** `js-dom:.textContent`: `Parsing TTML...` -> Replace with t('settings_ui_parsing_ttml') and add "settings_ui_parsing_ttml" to main/js/i18n.js
- [ ] **L1239** `js-dom:.textContent`: `Fetching songwriters from Genius...` -> Replace with t('settings_ui_fetching_songwriters_from_genius') and add "settings_ui_fetching_songwriters_from_genius" to main/js/i18n.js
- [ ] **L1243** `js-dom:.textContent`: `Fetched ${writers.length} songwriter(s)!` -> Replace with t('settings_ui_fetched_songwriter_s') and add "settings_ui_fetched_songwriter_s" to main/js/i18n.js
- [ ] **L1245** `js-dom:.textContent`: `No songwriters found on Genius.` -> Replace with t('settings_ui_no_songwriters_found_on_genius') and add "settings_ui_no_songwriters_found_on_genius" to main/js/i18n.js
- [ ] **L1249** `js-dom:.textContent`: `Error fetching songwriters:` -> Replace with t('settings_ui_error_fetching_songwriters') and add "settings_ui_error_fetching_songwriters" to main/js/i18n.js
- [ ] **L1279** `js-dom:.textContent`: `Error parsing TTML:` -> Replace with t('settings_ui_error_parsing_ttml') and add "settings_ui_error_parsing_ttml" to main/js/i18n.js
- [ ] **L1289** `js-dom:.textContent`: `Test TTML Lyrics` -> Replace with t('settings_ui_test_ttml_lyrics') and add "settings_ui_test_ttml_lyrics" to main/js/i18n.js
- [ ] **L1363** `js-dom:.textContent`: `Clear current song state cache` -> Replace with t('settings_ui_clear_current_song_state_cache') and add "settings_ui_clear_current_song_state_cache" to main/js/i18n.js
- [ ] **L1372** `js-dom:.textContent`: `Clear all stored lyrics caches` -> Replace with t('settings_ui_clear_all_stored_lyrics_caches') and add "settings_ui_clear_all_stored_lyrics_caches" to main/js/i18n.js
- [ ] **L1381** `js-dom:.textContent`: `Clear current song state` -> Replace with t('settings_ui_clear_current_song_state') and add "settings_ui_clear_current_song_state" to main/js/i18n.js
- [ ] **L865** `js-attr:aria-label`: `Enable ${ext.name}` -> Replace with t('settings_ui_enable') and add "settings_ui_enable" to main/js/i18n.js
- [ ] **L1330** `js-attr:aria-label`: `Playback Offset` -> Replace with t('settings_ui_playback_offset') and add "settings_ui_playback_offset" to main/js/i18n.js
- [ ] **L479** `js-template-html`: `EQ Preset:` -> Replace with t('settings_ui_eq_preset') and add "settings_ui_eq_preset" to main/js/i18n.js
- [ ] **L687** `js-template-html`: `Extension Guide` -> Replace with t('settings_ui_extension_guide') and add "settings_ui_extension_guide" to main/js/i18n.js
- [ ] **L703** `js-template-html`: `LyricsFlow Extension Guide` -> Replace with t('settings_ui_lyricsflow_extension_guide') and add "settings_ui_lyricsflow_extension_guide" to main/js/i18n.js
- [ ] **L705** `js-template-html`: `Extension Structure` -> Replace with t('settings_ui_extension_structure') and add "settings_ui_extension_structure" to main/js/i18n.js
- [ ] **L706** `js-template-html`: `Every extension is a zip file with at least two files:` -> Replace with t('settings_ui_every_extension_is_a_zip') and add "settings_ui_every_extension_is_a_zip" to main/js/i18n.js
- [ ] **L712** `js-template-html`: `config.json` -> Replace with t('settings_ui_config_json') and add "settings_ui_config_json" to main/js/i18n.js
- [ ] **L713** `js-template-html`: `Describes your extension:` -> Replace with t('settings_ui_describes_your_extension') and add "settings_ui_describes_your_extension" to main/js/i18n.js
- [ ] **L724** `js-template-html`: `script.js` -> Replace with t('settings_ui_script_js') and add "settings_ui_script_js" to main/js/i18n.js
- [ ] **L725** `js-template-html`: `Your extension's code! It has access to:` -> Replace with t('settings_ui_your_extension_s_code_it') and add "settings_ui_your_extension_s_code_it" to main/js/i18n.js
- [ ] **L734** `js-template-html`: `Check out the` -> Replace with t('settings_ui_check_out_the') and add "settings_ui_check_out_the" to main/js/i18n.js
- [ ] **L736** `js-template-html`: `Hello World (simple example)` -> Replace with t('settings_ui_hello_world_simple_example') and add "settings_ui_hello_world_simple_example" to main/js/i18n.js
- [ ] **L737** `js-template-html`: `Lyrics Downloader` -> Replace with t('settings_ui_lyrics_downloader') and add "settings_ui_lyrics_downloader" to main/js/i18n.js
- [ ] **L738** `js-template-html`: `Custom Lyrics Provider` -> Replace with t('settings_ui_custom_lyrics_provider') and add "settings_ui_custom_lyrics_provider" to main/js/i18n.js
- [ ] **L739** `js-template-html`: `Custom Background Changer` -> Replace with t('settings_ui_custom_background_changer') and add "settings_ui_custom_background_changer" to main/js/i18n.js
- [ ] **L740** `js-template-html`: `Lyrics Highlighter` -> Replace with t('settings_ui_lyrics_highlighter') and add "settings_ui_lyrics_highlighter" to main/js/i18n.js
- [ ] **L741** `js-template-html`: `Sleep Timer` -> Replace with t('settings_ui_sleep_timer') and add "settings_ui_sleep_timer" to main/js/i18n.js
- [ ] **L742** `js-template-html`: `Keyboard Shortcuts` -> Replace with t('settings_ui_keyboard_shortcuts') and add "settings_ui_keyboard_shortcuts" to main/js/i18n.js
- [ ] **L743** `js-template-html`: `Playlist Exporter` -> Replace with t('settings_ui_playlist_exporter') and add "settings_ui_playlist_exporter" to main/js/i18n.js
- [ ] **L747** `js-template-html`: `Zip your` -> Replace with t('settings_ui_zip_your') and add "settings_ui_zip_your" to main/js/i18n.js
- [ ] **L940** `js-template-html`: `Join Discord Server` -> Replace with t('settings_ui_join_discord_server') and add "settings_ui_join_discord_server" to main/js/i18n.js
- [ ] **L1050** `js-template-html`: `Manage Providers` -> Replace with t('settings_ui_manage_providers') and add "settings_ui_manage_providers" to main/js/i18n.js
- [ ] **L1168** `js-template-html`: `TTML Tester` -> Replace with t('settings_ui_ttml_tester') and add "settings_ui_ttml_tester" to main/js/i18n.js
- [ ] **L1302** `js-template-html`: `Playback Offset` -> Replace with t('settings_ui_playback_offset') and add "settings_ui_playback_offset" to main/js/i18n.js
- [ ] **L1303** `js-template-html`: `Shift lyrics timing in milliseconds. Negative values show lyrics earlier; positive values delay t...` -> Replace with t('settings_ui_shift_lyrics_timing_in_milliseconds') and add "settings_ui_shift_lyrics_timing_in_milliseconds" to main/js/i18n.js
- [ ] **L39** `js-obj-prop:label`: `Appearance` -> Replace with t('settings_ui_appearance') and add "settings_ui_appearance" to main/js/i18n.js
- [ ] **L44** `js-obj-prop:label`: `Playback & Audio` -> Replace with t('settings_ui_playback_audio') and add "settings_ui_playback_audio" to main/js/i18n.js
- [ ] **L49** `js-obj-prop:label`: `Lyrics & Sources` -> Replace with t('settings_ui_lyrics_sources') and add "settings_ui_lyrics_sources" to main/js/i18n.js
- [ ] **L54** `js-obj-prop:label`: `Extensions` -> Replace with t('settings_ui_extensions') and add "settings_ui_extensions" to main/js/i18n.js
- [ ] **L59** `js-obj-prop:label`: `Advanced & Tools` -> Replace with t('settings_ui_advanced_tools') and add "settings_ui_advanced_tools" to main/js/i18n.js
- [ ] **L64** `js-obj-prop:label`: `Developer` -> Replace with t('settings_ui_developer') and add "settings_ui_developer" to main/js/i18n.js
- [ ] **L504** `js-obj-prop:title`: `Save EQ Preset` -> Replace with t('settings_ui_save_eq_preset') and add "settings_ui_save_eq_preset" to main/js/i18n.js
- [ ] **L504** `js-obj-prop:message`: `Enter a name for this preset:` -> Replace with t('settings_ui_enter_a_name_for_this') and add "settings_ui_enter_a_name_for_this" to main/js/i18n.js
- [ ] **L504** `js-obj-prop:placeholder`: `My Preset` -> Replace with t('settings_ui_my_preset') and add "settings_ui_my_preset" to main/js/i18n.js
- [ ] **L509** `js-obj-prop:message`: `Saved EQ preset "${name.trim()}".` -> Replace with t('settings_ui_saved_eq_preset') and add "settings_ui_saved_eq_preset" to main/js/i18n.js
- [ ] **L520** `js-obj-prop:message`: `Built-in presets cannot be deleted.` -> Replace with t('settings_ui_built_in_presets_cannot_be') and add "settings_ui_built_in_presets_cannot_be" to main/js/i18n.js
- [ ] **L528** `js-obj-prop:message`: `Deleted preset "${name}"` -> Replace with t('settings_ui_deleted_preset') and add "settings_ui_deleted_preset" to main/js/i18n.js
- [ ] **L529** `js-obj-prop:actionLabel`: `Undo` -> Replace with t('settings_ui_undo') and add "settings_ui_undo" to main/js/i18n.js
- [ ] **L824** `js-obj-prop:message`: `Failed to install extension:` -> Replace with t('settings_ui_failed_to_install_extension') and add "settings_ui_failed_to_install_extension" to main/js/i18n.js
- [ ] **L878** `js-obj-prop:title`: `Remove Extension` -> Replace with t('settings_ui_remove_extension') and add "settings_ui_remove_extension" to main/js/i18n.js
- [ ] **L879** `js-obj-prop:message`: `Are you sure you want to remove this extension?` -> Replace with t('settings_ui_are_you_sure_you_want') and add "settings_ui_are_you_sure_you_want" to main/js/i18n.js
- [ ] **L880** `js-obj-prop:confirmText`: `Remove` -> Replace with t('settings_ui_remove') and add "settings_ui_remove" to main/js/i18n.js
- [ ] **L978** `js-obj-prop:message`: `No lyrics loaded to export.` -> Replace with t('settings_ui_no_lyrics_loaded_to_export') and add "settings_ui_no_lyrics_loaded_to_export" to main/js/i18n.js
- [ ] **L1026** `js-obj-prop:message`: `Export failed:` -> Replace with t('settings_ui_export_failed') and add "settings_ui_export_failed" to main/js/i18n.js
- [ ] **L1229** `js-obj-prop:title`: `Genius Songwriters` -> Replace with t('settings_ui_genius_songwriters') and add "settings_ui_genius_songwriters" to main/js/i18n.js
- [ ] **L1230** `js-obj-prop:message`: `TTML has no songwriters! Would you like to fetch songwriters from Genius? You'll need to enter so...` -> Replace with t('settings_ui_ttml_has_no_songwriters_would') and add "settings_ui_ttml_has_no_songwriters_would" to main/js/i18n.js
- [ ] **L1231** `js-obj-prop:confirmText`: `Fetch` -> Replace with t('settings_ui_fetch') and add "settings_ui_fetch" to main/js/i18n.js
- [ ] **L1232** `js-obj-prop:cancelText`: `Skip` -> Replace with t('settings_ui_skip') and add "settings_ui_skip" to main/js/i18n.js
- [ ] **L1235** `js-obj-prop:title`: `Song Title` -> Replace with t('settings_ui_song_title') and add "settings_ui_song_title" to main/js/i18n.js
- [ ] **L1235** `js-obj-prop:placeholder`: `Enter song title` -> Replace with t('settings_ui_enter_song_title') and add "settings_ui_enter_song_title" to main/js/i18n.js
- [ ] **L1236** `js-obj-prop:title`: `Artist Name` -> Replace with t('settings_ui_artist_name') and add "settings_ui_artist_name" to main/js/i18n.js
- [ ] **L1236** `js-obj-prop:placeholder`: `Enter artist name` -> Replace with t('settings_ui_enter_artist_name') and add "settings_ui_enter_artist_name" to main/js/i18n.js
- [ ] **L1266** `js-obj-prop:message`: `TTML loaded! Please wait while we apply it...` -> Replace with t('settings_ui_ttml_loaded_please_wait_while') and add "settings_ui_ttml_loaded_please_wait_while" to main/js/i18n.js
- [ ] **L1272** `js-obj-prop:message`: `Opening player with test TTML! Please upload an audio file to play along!` -> Replace with t('settings_ui_opening_player_with_test_ttml') and add "settings_ui_opening_player_with_test_ttml" to main/js/i18n.js
- [ ] **L847** `js-expr:?`: `<div style="font-size: 12px; opacity: 0.6; margin-top: 4px;">${escapeHTML(ext.description)}</div>` -> Replace with t('settings_ui_div_style_font_size_12px') and add "settings_ui_div_style_font_size_12px" to main/js/i18n.js
- [ ] **L848** `js-expr:?`: `<div style="font-size: 11px; opacity: 0.5; margin-top: 2px;">by ${escapeHTML(ext.author)}</div>` -> Replace with t('settings_ui_div_style_font_size_11px') and add "settings_ui_div_style_font_size_11px" to main/js/i18n.js
- [ ] **L1313** `js-expr:?`: `0ms (Sync)` -> Replace with t('settings_ui_0ms_sync') and add "settings_ui_0ms_sync" to main/js/i18n.js

### `js/solarium-controls.js` (2)

- [ ] **L116** `js-expr:||`: `Full (All Buttons & Elements)` -> Replace with t('solarium_controls_full_all_buttons_elements') and add "solarium_controls_full_all_buttons_elements" to main/js/i18n.js
- [ ] **L450** `js-expr:||`: `Full (All Buttons & Elements)` -> Replace with t('solarium_controls_full_all_buttons_elements') and add "solarium_controls_full_all_buttons_elements" to main/js/i18n.js

### `js/song-downloader.js` (12)

- [ ] **L298** `js-template-html`: `Download Full Album` -> Replace with t('song_downloader_download_full_album') and add "song_downloader_download_full_album" to main/js/i18n.js
- [ ] **L119** `js-expr:?`: `error showing` -> Replace with t('song_downloader_error_showing') and add "song_downloader_error_showing" to main/js/i18n.js
- [ ] **L275** `js-expr:||`: `Unknown Album` -> Replace with t('song_downloader_unknown_album') and add "song_downloader_unknown_album" to main/js/i18n.js
- [ ] **L276** `js-expr:||`: `Unknown Artist` -> Replace with t('song_downloader_unknown_artist') and add "song_downloader_unknown_artist" to main/js/i18n.js
- [ ] **L305** `js-expr:||`: `Track ${idx + 1}` -> Replace with t('song_downloader_track') and add "song_downloader_track" to main/js/i18n.js
- [ ] **L313** `js-expr:return`: `<div class="dl-album-track-row" data-id="${tId}"> <div class="lf-dl-track-left"> <span class="lf-...` -> Replace with t('song_downloader_div_class_dl_album_track') and add "song_downloader_div_class_dl_album_track" to main/js/i18n.js
- [ ] **L460** `js-expr:?`: `Album` -> Replace with t('song_downloader_album') and add "song_downloader_album" to main/js/i18n.js
- [ ] **L460** `js-expr::`: `Song` -> Replace with t('song_downloader_song') and add "song_downloader_song" to main/js/i18n.js
- [ ] **L463** `js-expr:?`: `Open Album` -> Replace with t('song_downloader_open_album') and add "song_downloader_open_album" to main/js/i18n.js
- [ ] **L463** `js-expr::`: `Download` -> Replace with t('song_downloader_download') and add "song_downloader_download" to main/js/i18n.js
- [ ] **L487** `js-expr:||`: `Download failed.` -> Replace with t('song_downloader_download_failed') and add "song_downloader_download_failed" to main/js/i18n.js
- [ ] **L324** `js-var:title`: `Download this track` -> Replace with t('song_downloader_download_this_track') and add "song_downloader_download_this_track" to main/js/i18n.js

### `js/taste-signals.js` (4)

- [ ] **L726** `js-expr:||`: `Song` -> Replace with t('taste_signals_song') and add "taste_signals_song" to main/js/i18n.js
- [ ] **L727** `js-expr:||`: `Artist` -> Replace with t('taste_signals_artist') and add "taste_signals_artist" to main/js/i18n.js
- [ ] **L748** `js-expr:||`: `Song` -> Replace with t('taste_signals_song') and add "taste_signals_song" to main/js/i18n.js
- [ ] **L749** `js-expr:||`: `Artist` -> Replace with t('taste_signals_artist') and add "taste_signals_artist" to main/js/i18n.js

### `js/toast.js` (1)

- [ ] **L61** `js-expr:||`: `Undo` -> Replace with t('toast_undo') and add "toast_undo" to main/js/i18n.js

### `js/ttml-parser.js` (4)

- [ ] **L691** `js-expr:?`: `xml:lang="${escapeXml(data.Language)}"` -> Replace with t('ttml_parser_xml_lang') and add "ttml_parser_xml_lang" to main/js/i18n.js
- [ ] **L692** `js-expr::`: `Word` -> Replace with t('ttml_parser_word') and add "ttml_parser_word" to main/js/i18n.js
- [ ] **L730** `js-expr:?`: `dur="${formatTimestamp(maxEndTime)}"` -> Replace with t('ttml_parser_dur') and add "ttml_parser_dur" to main/js/i18n.js
- [ ] **L781** `js-expr:?`: `itunes:songPart="${escapeXml(div.songPart)}"` -> Replace with t('ttml_parser_itunes_songpart') and add "ttml_parser_itunes_songpart" to main/js/i18n.js

### `js/upload.js` (368)

- [ ] **L688** `js-dom:.textContent`: `${stagedAudio.length} tracks` -> Replace with t('upload_tracks') and add "upload_tracks" to main/js/i18n.js
- [ ] **L714** `js-dom:.textContent`: `Processing Queue...` -> Replace with t('upload_processing_queue') and add "upload_processing_queue" to main/js/i18n.js
- [ ] **L722** `js-dom:.textContent`: `Reading ${i + 1}/${stagedAudio.length}: ${item.file.name}...` -> Replace with t('upload_reading') and add "upload_reading" to main/js/i18n.js
- [ ] **L1775** `js-dom:.textContent`: `No full lyrics available for this song.` -> Replace with t('upload_no_full_lyrics_available_for') and add "upload_no_full_lyrics_available_for" to main/js/i18n.js
- [ ] **L9722** `js-dom:.textContent`: `Fetching ${i + 1}/${tracks.length}: ${t.name || t.trackName || ''}...` -> Replace with t('upload_fetching') and add "upload_fetching" to main/js/i18n.js
- [ ] **L10439** `js-dom:.textContent`: `Checking...` -> Replace with t('upload_checking') and add "upload_checking" to main/js/i18n.js
- [ ] **L10449** `js-dom:.textContent`: `Re-check Status` -> Replace with t('upload_re_check_status') and add "upload_re_check_status" to main/js/i18n.js
- [ ] **L10452** `js-dom:.textContent`: `Re-check Status` -> Replace with t('upload_re_check_status') and add "upload_re_check_status" to main/js/i18n.js
- [ ] **L3948** `js-dialog:showToast`: `Live radio stations are not supported yet.` -> Replace with t('upload_live_radio_stations_are_not') and add "upload_live_radio_stations_are_not" to main/js/i18n.js
- [ ] **L1355** `js-template-html`: `Dolby Atmos` -> Replace with t('upload_dolby_atmos') and add "upload_dolby_atmos" to main/js/i18n.js
- [ ] **L1356** `js-template-html`: `Hi-Res Lossless` -> Replace with t('upload_hi_res_lossless') and add "upload_hi_res_lossless" to main/js/i18n.js
- [ ] **L1357** `js-template-html`: `Lossless` -> Replace with t('upload_lossless') and add "upload_lossless" to main/js/i18n.js
- [ ] **L1486** `js-template-html`: `Lyrics` -> Replace with t('upload_lyrics') and add "upload_lyrics" to main/js/i18n.js
- [ ] **L1489** `js-template-html`: `View Full Lyrics` -> Replace with t('upload_view_full_lyrics') and add "upload_view_full_lyrics" to main/js/i18n.js
- [ ] **L1497** `js-template-html`: `Performing Artists` -> Replace with t('upload_performing_artists') and add "upload_performing_artists" to main/js/i18n.js
- [ ] **L1506** `js-template-html`: `Composition & Lyrics` -> Replace with t('upload_composition_lyrics') and add "upload_composition_lyrics" to main/js/i18n.js
- [ ] **L1515** `js-template-html`: `Production & Engineering` -> Replace with t('upload_production_engineering') and add "upload_production_engineering" to main/js/i18n.js
- [ ] **L1526** `js-template-html`: `Music Videos` -> Replace with t('upload_music_videos') and add "upload_music_videos" to main/js/i18n.js
- [ ] **L1987** `js-template-html`: `Building your personalized mix from your listening history...` -> Replace with t('upload_building_your_personalized_mix_from') and add "upload_building_your_personalized_mix_from" to main/js/i18n.js
- [ ] **L2014** `js-template-html`: `Not Enough Listening History Yet` -> Replace with t('upload_not_enough_listening_history_yet') and add "upload_not_enough_listening_history_yet" to main/js/i18n.js
- [ ] **L2041** `js-template-html`: `Top Artist` -> Replace with t('upload_top_artist') and add "upload_top_artist" to main/js/i18n.js
- [ ] **L2046** `js-template-html`: `Top Song` -> Replace with t('upload_top_song') and add "upload_top_song" to main/js/i18n.js
- [ ] **L2051** `js-template-html`: `Minutes Listened` -> Replace with t('upload_minutes_listened') and add "upload_minutes_listened" to main/js/i18n.js
- [ ] **L2056** `js-template-html`: `Listening Vibe` -> Replace with t('upload_listening_vibe') and add "upload_listening_vibe" to main/js/i18n.js
- [ ] **L2517** `js-template-html`: `Familiar` -> Replace with t('upload_familiar') and add "upload_familiar" to main/js/i18n.js
- [ ] **L2517** `js-template-html`: `Discovery` -> Replace with t('upload_discovery') and add "upload_discovery" to main/js/i18n.js
- [ ] **L2521** `js-template-html`: `Chill` -> Replace with t('upload_chill') and add "upload_chill" to main/js/i18n.js
- [ ] **L2521** `js-template-html`: `Hype` -> Replace with t('upload_hype') and add "upload_hype" to main/js/i18n.js
- [ ] **L2525** `js-template-html`: `Classic` -> Replace with t('upload_classic') and add "upload_classic" to main/js/i18n.js
- [ ] **L2525** `js-template-html`: `New` -> Replace with t('upload_new') and add "upload_new" to main/js/i18n.js
- [ ] **L2600** `js-template-html`: `Tailored Modes` -> Replace with t('upload_tailored_modes') and add "upload_tailored_modes" to main/js/i18n.js
- [ ] **L2605** `js-template-html`: `100% New` -> Replace with t('upload_100_new') and add "upload_100_new" to main/js/i18n.js
- [ ] **L2607** `js-template-html`: `Discovery Only` -> Replace with t('upload_discovery_only') and add "upload_discovery_only" to main/js/i18n.js
- [ ] **L2608** `js-template-html`: `Unheard tracks & deep cuts` -> Replace with t('upload_unheard_tracks_deep_cuts') and add "upload_unheard_tracks_deep_cuts" to main/js/i18n.js
- [ ] **L2613** `js-template-html`: `Comfort` -> Replace with t('upload_comfort') and add "upload_comfort" to main/js/i18n.js
- [ ] **L2615** `js-template-html`: `Comfort Zone` -> Replace with t('upload_comfort_zone') and add "upload_comfort_zone" to main/js/i18n.js
- [ ] **L2616** `js-template-html`: `Zero-skip proven favorites` -> Replace with t('upload_zero_skip_proven_favorites') and add "upload_zero_skip_proven_favorites" to main/js/i18n.js
- [ ] **L4208** `js-template-html`: `Record Label` -> Replace with t('upload_record_label') and add "upload_record_label" to main/js/i18n.js
- [ ] **L4553** `js-template-html`: `Dolby Atmos` -> Replace with t('upload_dolby_atmos') and add "upload_dolby_atmos" to main/js/i18n.js
- [ ] **L4554** `js-template-html`: `Hi-Res Lossless` -> Replace with t('upload_hi_res_lossless') and add "upload_hi_res_lossless" to main/js/i18n.js
- [ ] **L4555** `js-template-html`: `Lossless` -> Replace with t('upload_lossless') and add "upload_lossless" to main/js/i18n.js
- [ ] **L4556** `js-template-html`: `Apple Digital Master` -> Replace with t('upload_apple_digital_master') and add "upload_apple_digital_master" to main/js/i18n.js
- [ ] **L5501** `js-template-html`: `').replace(/&amp;nbsp;/g, ' ').replace(/\n/g, '` -> Replace with t('upload_replace_amp_nbsp_g_replace') and add "upload_replace_amp_nbsp_g_replace" to main/js/i18n.js
- [ ] **L6011** `js-template-html`: `Live Albums` -> Replace with t('upload_live_albums') and add "upload_live_albums" to main/js/i18n.js
- [ ] **L6757** `js-template-html`: `No playlists found for this curator.` -> Replace with t('upload_no_playlists_found_for_this') and add "upload_no_playlists_found_for_this" to main/js/i18n.js
- [ ] **L6779** `js-template-html`: `Curated Playlists` -> Replace with t('upload_curated_playlists') and add "upload_curated_playlists" to main/js/i18n.js
- [ ] **L7022** `js-template-html`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L7023** `js-template-html`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L7024** `js-template-html`: `Album` -> Replace with t('upload_album') and add "upload_album" to main/js/i18n.js
- [ ] **L7025** `js-template-html`: `Time` -> Replace with t('upload_time') and add "upload_time" to main/js/i18n.js
- [ ] **L7853** `js-template-html`: `Views` -> Replace with t('upload_views') and add "upload_views" to main/js/i18n.js
- [ ] **L7860** `js-template-html`: `Views` -> Replace with t('upload_views') and add "upload_views" to main/js/i18n.js
- [ ] **L7864** `js-template-html`: `Title` -> Replace with t('upload_title') and add "upload_title" to main/js/i18n.js
- [ ] **L7868** `js-template-html`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L7872** `js-template-html`: `Upload date` -> Replace with t('upload_upload_date') and add "upload_upload_date" to main/js/i18n.js
- [ ] **L7876** `js-template-html`: `Song length` -> Replace with t('upload_song_length') and add "upload_song_length" to main/js/i18n.js
- [ ] **L9205** `js-template-html`: `Apple Music` -> Replace with t('upload_apple_music') and add "upload_apple_music" to main/js/i18n.js
- [ ] **L9286** `js-template-html`: `All your favorite tracks in one playlist.` -> Replace with t('upload_all_your_favorite_tracks_in') and add "upload_all_your_favorite_tracks_in" to main/js/i18n.js
- [ ] **L9290** `js-template-html`: `Shuffle` -> Replace with t('upload_shuffle') and add "upload_shuffle" to main/js/i18n.js
- [ ] **L9297** `js-template-html`: `✓ Added` -> Replace with t('upload_added') and add "upload_added" to main/js/i18n.js
- [ ] **L9304** `js-template-html`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L9305** `js-template-html`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L9306** `js-template-html`: `Album` -> Replace with t('upload_album') and add "upload_album" to main/js/i18n.js
- [ ] **L9333** `js-template-html`: `Suggested Songs` -> Replace with t('upload_suggested_songs') and add "upload_suggested_songs" to main/js/i18n.js
- [ ] **L9334** `js-template-html`: `Based on the music in this playlist` -> Replace with t('upload_based_on_the_music_in') and add "upload_based_on_the_music_in" to main/js/i18n.js
- [ ] **L9338** `js-template-html`: `Refresh` -> Replace with t('upload_refresh') and add "upload_refresh" to main/js/i18n.js
- [ ] **L9446** `js-template-html`: `No suggestions found.` -> Replace with t('upload_no_suggestions_found') and add "upload_no_suggestions_found" to main/js/i18n.js
- [ ] **L9913** `js-template-html`: `Shuffle` -> Replace with t('upload_shuffle') and add "upload_shuffle" to main/js/i18n.js
- [ ] **L9920** `js-template-html`: `✓ Added` -> Replace with t('upload_added') and add "upload_added" to main/js/i18n.js
- [ ] **L9930** `js-template-html`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L9931** `js-template-html`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L9932** `js-template-html`: `Album` -> Replace with t('upload_album') and add "upload_album" to main/js/i18n.js
- [ ] **L9946** `js-template-html`: `Suggested Songs` -> Replace with t('upload_suggested_songs') and add "upload_suggested_songs" to main/js/i18n.js
- [ ] **L9947** `js-template-html`: `Based on the music in this playlist` -> Replace with t('upload_based_on_the_music_in') and add "upload_based_on_the_music_in" to main/js/i18n.js
- [ ] **L9951** `js-template-html`: `Refresh` -> Replace with t('upload_refresh') and add "upload_refresh" to main/js/i18n.js
- [ ] **L10084** `js-template-html`: `No suggestions found.` -> Replace with t('upload_no_suggestions_found') and add "upload_no_suggestions_found" to main/js/i18n.js
- [ ] **L10373** `js-template-html`: `System Degradation Detected:` -> Replace with t('upload_system_degradation_detected') and add "upload_system_degradation_detected" to main/js/i18n.js
- [ ] **L10385** `js-template-html`: `acknowledge` -> Replace with t('upload_acknowledge') and add "upload_acknowledge" to main/js/i18n.js
- [ ] **L1360** `js-template-attr:title`: `Explicit` -> Replace with t('upload_explicit') and add "upload_explicit" to main/js/i18n.js
- [ ] **L1477** `js-template-attr:title`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L1745** `js-template-attr:aria-label`: `Close` -> Replace with t('upload_close') and add "upload_close" to main/js/i18n.js
- [ ] **L2514** `js-template-attr:title`: `Tune Recommendations` -> Replace with t('upload_tune_recommendations') and add "upload_tune_recommendations" to main/js/i18n.js
- [ ] **L2761** `js-template-attr:aria-label`: `Previous` -> Replace with t('upload_previous') and add "upload_previous" to main/js/i18n.js
- [ ] **L2796** `js-template-attr:aria-label`: `Next` -> Replace with t('upload_next') and add "upload_next" to main/js/i18n.js
- [ ] **L2812** `js-template-attr:aria-label`: `Previous` -> Replace with t('upload_previous') and add "upload_previous" to main/js/i18n.js
- [ ] **L2830** `js-template-attr:title`: `Explicit` -> Replace with t('upload_explicit') and add "upload_explicit" to main/js/i18n.js
- [ ] **L2838** `js-template-attr:aria-label`: `Next` -> Replace with t('upload_next') and add "upload_next" to main/js/i18n.js
- [ ] **L2853** `js-template-attr:aria-label`: `Previous` -> Replace with t('upload_previous') and add "upload_previous" to main/js/i18n.js
- [ ] **L2870** `js-template-attr:title`: `Explicit` -> Replace with t('upload_explicit') and add "upload_explicit" to main/js/i18n.js
- [ ] **L2877** `js-template-attr:aria-label`: `Next` -> Replace with t('upload_next') and add "upload_next" to main/js/i18n.js
- [ ] **L3015** `js-template-attr:aria-label`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L3477** `js-template-attr:title`: `Remove` -> Replace with t('upload_remove') and add "upload_remove" to main/js/i18n.js
- [ ] **L3477** `js-template-attr:aria-label`: `Remove from search history` -> Replace with t('upload_remove_from_search_history') and add "upload_remove_from_search_history" to main/js/i18n.js
- [ ] **L4559** `js-template-attr:title`: `Explicit` -> Replace with t('upload_explicit') and add "upload_explicit" to main/js/i18n.js
- [ ] **L4577** `js-template-attr:title`: `Back` -> Replace with t('upload_back') and add "upload_back" to main/js/i18n.js
- [ ] **L4581** `js-template-attr:title`: `Share` -> Replace with t('upload_share') and add "upload_share" to main/js/i18n.js
- [ ] **L4584** `js-template-attr:title`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L4608** `js-template-attr:title`: `Shuffle` -> Replace with t('upload_shuffle') and add "upload_shuffle" to main/js/i18n.js
- [ ] **L4805** `js-template-attr:aria-label`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L5514** `js-template-attr:title`: `Explicit` -> Replace with t('upload_explicit') and add "upload_explicit" to main/js/i18n.js
- [ ] **L5537** `js-template-attr:title`: `Add to Library` -> Replace with t('upload_add_to_library') and add "upload_add_to_library" to main/js/i18n.js
- [ ] **L5565** `js-template-attr:aria-label`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L5726** `js-template-attr:title`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L5735** `js-template-attr:title`: `Back` -> Replace with t('upload_back') and add "upload_back" to main/js/i18n.js
- [ ] **L5739** `js-template-attr:title`: `Share` -> Replace with t('upload_share') and add "upload_share" to main/js/i18n.js
- [ ] **L5742** `js-template-attr:title`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L5909** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L5910** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L5923** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L5924** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L5938** `js-template-attr:title`: `View All Albums` -> Replace with t('upload_view_all_albums') and add "upload_view_all_albums" to main/js/i18n.js
- [ ] **L5942** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L5943** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L5957** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L5958** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L5971** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L5972** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L5985** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L5986** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L5999** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L6000** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L6013** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L6014** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L6027** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L6028** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L6041** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L6042** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L6055** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L6056** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L6069** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L6070** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L6091** `js-template-attr:title`: `Scroll Left` -> Replace with t('upload_scroll_left') and add "upload_scroll_left" to main/js/i18n.js
- [ ] **L6092** `js-template-attr:title`: `Scroll Right` -> Replace with t('upload_scroll_right') and add "upload_scroll_right" to main/js/i18n.js
- [ ] **L6911** `js-template-attr:title`: `Explicit` -> Replace with t('upload_explicit') and add "upload_explicit" to main/js/i18n.js
- [ ] **L6970** `js-template-attr:aria-label`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L7007** `js-template-attr:title`: `Shuffle` -> Replace with t('upload_shuffle') and add "upload_shuffle" to main/js/i18n.js
- [ ] **L7081** `js-template-attr:aria-label`: `Close` -> Replace with t('upload_close') and add "upload_close" to main/js/i18n.js
- [ ] **L7844** `js-template-attr:placeholder`: `Search title, artist, album, or paste a track link` -> Replace with t('upload_search_title_artist_album_or') and add "upload_search_title_artist_album_or" to main/js/i18n.js
- [ ] **L7883** `js-template-attr:title`: `Toggle Ascending / Descending` -> Replace with t('upload_toggle_ascending_descending') and add "upload_toggle_ascending_descending" to main/js/i18n.js
- [ ] **L9206** `js-template-attr:title`: `Delete Playlist` -> Replace with t('upload_delete_playlist') and add "upload_delete_playlist" to main/js/i18n.js
- [ ] **L9459** `js-template-attr:title`: `Add to Playlist` -> Replace with t('upload_add_to_playlist') and add "upload_add_to_playlist" to main/js/i18n.js
- [ ] **L9844** `js-template-attr:aria-label`: `Back` -> Replace with t('upload_back') and add "upload_back" to main/js/i18n.js
- [ ] **L9848** `js-template-attr:aria-label`: `Share` -> Replace with t('upload_share') and add "upload_share" to main/js/i18n.js
- [ ] **L9851** `js-template-attr:aria-label`: `More` -> Replace with t('upload_more') and add "upload_more" to main/js/i18n.js
- [ ] **L9863** `js-template-attr:title`: `Shuffle` -> Replace with t('upload_shuffle') and add "upload_shuffle" to main/js/i18n.js
- [ ] **L9872** `js-template-attr:title`: `Add to Library` -> Replace with t('upload_add_to_library') and add "upload_add_to_library" to main/js/i18n.js
- [ ] **L9922** `js-template-attr:title`: `Share` -> Replace with t('upload_share') and add "upload_share" to main/js/i18n.js
- [ ] **L10097** `js-template-attr:title`: `Add to Playlist` -> Replace with t('upload_add_to_playlist') and add "upload_add_to_playlist" to main/js/i18n.js
- [ ] **L2639** `js-obj-prop:eyebrow`: `Tailored Mode` -> Replace with t('upload_tailored_mode') and add "upload_tailored_mode" to main/js/i18n.js
- [ ] **L2948** `js-obj-prop:desc`: `Songs, albums, and playlists you add to your library will appear here.` -> Replace with t('upload_songs_albums_and_playlists_you') and add "upload_songs_albums_and_playlists_you" to main/js/i18n.js
- [ ] **L2950** `js-obj-prop:label`: `Explore New` -> Replace with t('upload_explore_new') and add "upload_explore_new" to main/js/i18n.js
- [ ] **L2951** `js-obj-prop:label`: `Search Music` -> Replace with t('upload_search_music') and add "upload_search_music" to main/js/i18n.js
- [ ] **L3197** `js-obj-prop:placeholder`: `Playlist Name` -> Replace with t('upload_playlist_name') and add "upload_playlist_name" to main/js/i18n.js
- [ ] **L4333** `js-obj-prop:message`: `Could not load music video: ${err.message}` -> Replace with t('upload_could_not_load_music_video') and add "upload_could_not_load_music_video" to main/js/i18n.js
- [ ] **L4667** `js-obj-prop:text`: `Listen to "${albumDisplayName}" by ${artistName} on LyricsFlow` -> Replace with t('upload_listen_to_by_on_lyricsflow') and add "upload_listen_to_by_on_lyricsflow" to main/js/i18n.js
- [ ] **L4683** `js-obj-prop:text`: `Listen to "${albumDisplayName}" by ${artistName} on LyricsFlow` -> Replace with t('upload_listen_to_by_on_lyricsflow') and add "upload_listen_to_by_on_lyricsflow" to main/js/i18n.js
- [ ] **L6262** `js-obj-prop:text`: `Check out ${displayName} on LyricsFlow` -> Replace with t('upload_check_out_on_lyricsflow') and add "upload_check_out_on_lyricsflow" to main/js/i18n.js
- [ ] **L7548** `js-obj-prop:message`: `Could not load track ${id}: ${err.message}` -> Replace with t('upload_could_not_load_track') and add "upload_could_not_load_track" to main/js/i18n.js
- [ ] **L8820** `js-obj-prop:text`: `Listen to "${title}" by ${artist} on LyricsFlow` -> Replace with t('upload_listen_to_by_on_lyricsflow') and add "upload_listen_to_by_on_lyricsflow" to main/js/i18n.js
- [ ] **L8924** `js-obj-prop:message`: `We will suggest less like this` -> Replace with t('upload_we_will_suggest_less_like') and add "upload_we_will_suggest_less_like" to main/js/i18n.js
- [ ] **L8933** `js-obj-prop:message`: `Muted "${tr.trackName || tr.name || 'Track'}"` -> Replace with t('upload_muted') and add "upload_muted" to main/js/i18n.js
- [ ] **L8943** `js-obj-prop:message`: `Muted artist "${artistLabel}"` -> Replace with t('upload_muted_artist') and add "upload_muted_artist" to main/js/i18n.js
- [ ] **L9145** `js-obj-prop:placeholder`: `Playlist Name` -> Replace with t('upload_playlist_name') and add "upload_playlist_name" to main/js/i18n.js
- [ ] **L9183** `js-obj-prop:desc`: `Create your first playlist to organize your favorite tracks and synced lyrics.` -> Replace with t('upload_create_your_first_playlist_to') and add "upload_create_your_first_playlist_to" to main/js/i18n.js
- [ ] **L9186** `js-obj-prop:label`: `Explore New` -> Replace with t('upload_explore_new') and add "upload_explore_new" to main/js/i18n.js
- [ ] **L9220** `js-obj-prop:title`: `Delete Playlist` -> Replace with t('upload_delete_playlist') and add "upload_delete_playlist" to main/js/i18n.js
- [ ] **L9479** `js-obj-prop:message`: `Added to playlist!` -> Replace with t('upload_added_to_playlist') and add "upload_added_to_playlist" to main/js/i18n.js
- [ ] **L9507** `js-obj-prop:placeholder`: `Playlist Name` -> Replace with t('upload_playlist_name') and add "upload_playlist_name" to main/js/i18n.js
- [ ] **L9576** `js-obj-prop:desc`: `Star any song to build your personal favourites collection.` -> Replace with t('upload_star_any_song_to_build') and add "upload_star_any_song_to_build" to main/js/i18n.js
- [ ] **L9578** `js-obj-prop:label`: `Search Songs` -> Replace with t('upload_search_songs') and add "upload_search_songs" to main/js/i18n.js
- [ ] **L9579** `js-obj-prop:label`: `Explore New` -> Replace with t('upload_explore_new') and add "upload_explore_new" to main/js/i18n.js
- [ ] **L9763** `js-obj-prop:message`: `Error loading tracks:` -> Replace with t('upload_error_loading_tracks') and add "upload_error_loading_tracks" to main/js/i18n.js
- [ ] **L9967** `js-obj-prop:text`: `Listen to "${name}" playlist on LyricsFlow` -> Replace with t('upload_listen_to_playlist_on_lyricsflow') and add "upload_listen_to_playlist_on_lyricsflow" to main/js/i18n.js
- [ ] **L10106** `js-obj-prop:message`: `Added to playlist!` -> Replace with t('upload_added_to_playlist') and add "upload_added_to_playlist" to main/js/i18n.js
- [ ] **L10550** `js-obj-prop:title`: `Search Anything` -> Replace with t('upload_search_anything') and add "upload_search_anything" to main/js/i18n.js
- [ ] **L10555** `js-obj-prop:title`: `Explore What’s New` -> Replace with t('upload_explore_what_s_new') and add "upload_explore_what_s_new" to main/js/i18n.js
- [ ] **L10560** `js-obj-prop:title`: `Synced Lyrics (yourLyrics)` -> Replace with t('upload_synced_lyrics_yourlyrics') and add "upload_synced_lyrics_yourlyrics" to main/js/i18n.js
- [ ] **L10565** `js-obj-prop:title`: `Local Upload` -> Replace with t('upload_local_upload') and add "upload_local_upload" to main/js/i18n.js
- [ ] **L670** `js-expr:?`: `✓ TTML Attached` -> Replace with t('upload_ttml_attached') and add "upload_ttml_attached" to main/js/i18n.js
- [ ] **L670** `js-expr::`: `⚡ Auto-fetch lyrics on play` -> Replace with t('upload_auto_fetch_lyrics_on_play') and add "upload_auto_fetch_lyrics_on_play" to main/js/i18n.js
- [ ] **L1125** `js-expr:||`: `Now Playing` -> Replace with t('upload_now_playing') and add "upload_now_playing" to main/js/i18n.js
- [ ] **L1155** `js-expr:?`: `<path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>` -> Replace with t('upload_path_d_m6_19h4v5h6v14zm8_14v14h4v5h') and add "upload_path_d_m6_19h4v5h6v14zm8_14v14h4v5h" to main/js/i18n.js
- [ ] **L1316** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L1341** `js-expr:?`: `<span class="am-album-artist-sep">, </span>` -> Replace with t('upload_span_class_am_album_artist') and add "upload_span_class_am_album_artist" to main/js/i18n.js
- [ ] **L1342** `js-expr::`: `<a href="javascript:void(0)" class="am-album-artist-link" data-artist-id="${escapeHTML(String(art...` -> Replace with t('upload_a_href_javascript_void_0') and add "upload_a_href_javascript_void_0" to main/js/i18n.js
- [ ] **L1347** `js-expr:||`: `Album` -> Replace with t('upload_album') and add "upload_album" to main/js/i18n.js
- [ ] **L1416** `js-expr:||`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L1417** `js-expr:||`: `Contributor` -> Replace with t('upload_contributor') and add "upload_contributor" to main/js/i18n.js
- [ ] **L1420** `js-expr:?`: `<img src="${cArt}" class="am-credit-avatar" alt="${escapeHTML(cName)}" onerror="this.outerHTML='<...` -> Replace with t('upload_img_src_class_am_credit') and add "upload_img_src_class_am_credit" to main/js/i18n.js
- [ ] **L1421** `js-expr::`: `<div class="am-credit-avatar">${getInitials(cName)}</div>` -> Replace with t('upload_div_class_am_credit_avatar') and add "upload_div_class_am_credit_avatar" to main/js/i18n.js
- [ ] **L1423** `js-expr:return`: `<div class="am-credit-item am-credit-item-am"> ${avatarMarkup} <div class="am-credit-info"> <span...` -> Replace with t('upload_div_class_am_credit_item') and add "upload_div_class_am_credit_item" to main/js/i18n.js
- [ ] **L1438** `js-expr:return`: `<div class="am-standard-media-card am-video-card-item am-am-video-card animate-fade" data-id="${v...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L1463** `js-expr:?`: `<span> · ${escapeHTML(genre)}</span>` -> Replace with t('upload_span_span') and add "upload_span_span" to main/js/i18n.js
- [ ] **L1464** `js-expr:?`: `<span> · ${releaseYear}</span>` -> Replace with t('upload_span_span') and add "upload_span_span" to main/js/i18n.js
- [ ] **L1465** `js-expr:?`: `<span> · ${formatDuration(attr.durationInMillis)}</span>` -> Replace with t('upload_span_span') and add "upload_span_span" to main/js/i18n.js
- [ ] **L1466** `js-expr:?`: `<span class="am-album-meta-badges">${traitBadges.join('')}</span>` -> Replace with t('upload_span_class_am_album_meta') and add "upload_span_class_am_album_meta" to main/js/i18n.js
- [ ] **L1484** `js-expr:?`: `<div class="am-song-section am-song-section-am"> <h3 class="am-song-section-heading am-has-chevro...` -> Replace with t('upload_div_class_am_song_section') and add "upload_div_class_am_song_section" to main/js/i18n.js
- [ ] **L1495** `js-expr:?`: `<div class="am-song-section am-song-section-am"> <h3 class="am-song-section-heading">Performing A...` -> Replace with t('upload_div_class_am_song_section') and add "upload_div_class_am_song_section" to main/js/i18n.js
- [ ] **L1504** `js-expr:?`: `<div class="am-song-section am-song-section-am"> <h3 class="am-song-section-heading">Composition ...` -> Replace with t('upload_div_class_am_song_section') and add "upload_div_class_am_song_section" to main/js/i18n.js
- [ ] **L1513** `js-expr:?`: `<div class="am-song-section am-song-section-am"> <h3 class="am-song-section-heading">Production &...` -> Replace with t('upload_div_class_am_song_section') and add "upload_div_class_am_song_section" to main/js/i18n.js
- [ ] **L1523** `js-expr:?`: `<div class="am-search-section am-album-shelf-sec"> <div class="am-section-header-row"> <h3 class=...` -> Replace with t('upload_div_class_am_search_section') and add "upload_div_class_am_search_section" to main/js/i18n.js
- [ ] **L1751** `js-expr:||`: `Lyrics` -> Replace with t('upload_lyrics') and add "upload_lyrics" to main/js/i18n.js
- [ ] **L1752** `js-expr:?`: `<div class="am-full-lyrics-modal-meta">${escapeHTML(subtitle)}</div>` -> Replace with t('upload_div_class_am_full_lyrics') and add "upload_div_class_am_full_lyrics" to main/js/i18n.js
- [ ] **L2028** `js-expr:?`: `<span class="am-mfy-track-badge">${escapeHTML(tr.badge)}</span>` -> Replace with t('upload_span_class_am_mfy_track') and add "upload_span_class_am_mfy_track" to main/js/i18n.js
- [ ] **L2029** `js-expr:?`: `· <span class="am-rec-reason">${escapeHTML(tr.reason)}</span>` -> Replace with t('upload_span_class_am_rec_reason') and add "upload_span_class_am_rec_reason" to main/js/i18n.js
- [ ] **L2038** `js-expr:?`: `<div class="am-wrapped-stats-grid"> <div class="am-wrapped-stat-card"> <span class="am-wrapped-st...` -> Replace with t('upload_div_class_am_wrapped_stats') and add "upload_div_class_am_wrapped_stats" to main/js/i18n.js
- [ ] **L2346** `js-expr:?`: `${topArtistNames.slice(0, 4).join(', ')} and more` -> Replace with t('upload_and_more') and add "upload_and_more" to main/js/i18n.js
- [ ] **L2347** `js-expr::`: `Listen to ${eligibility.required} songs to unlock (${eligibility.current}/${eligibility.required})` -> Replace with t('upload_listen_to_songs_to_unlock') and add "upload_listen_to_songs_to_unlock" to main/js/i18n.js
- [ ] **L2406** `js-expr:?`: `${topArtistNames.slice(0, 4).join(', ')} and more` -> Replace with t('upload_and_more') and add "upload_and_more" to main/js/i18n.js
- [ ] **L2407** `js-expr::`: `Listen to ${eligibility.required} songs to unlock Replay` -> Replace with t('upload_listen_to_songs_to_unlock') and add "upload_listen_to_songs_to_unlock" to main/js/i18n.js
- [ ] **L2417** `js-expr:||`: `Replay` -> Replace with t('upload_replay') and add "upload_replay" to main/js/i18n.js
- [ ] **L2447** `js-expr:?`: `<span class="am-rec-badge">${escapeHTML(item.badge)}</span>` -> Replace with t('upload_span_class_am_rec_badge') and add "upload_span_class_am_rec_badge" to main/js/i18n.js
- [ ] **L2453** `js-expr:?`: `<div class="am-rec-reason">${escapeHTML(item.reason)}</div>` -> Replace with t('upload_div_class_am_rec_reason') and add "upload_div_class_am_rec_reason" to main/js/i18n.js
- [ ] **L2582** `js-expr:?`: `<span class="am-rec-badge">${escapeHTML(item.badge)}</span>` -> Replace with t('upload_span_class_am_rec_badge') and add "upload_span_class_am_rec_badge" to main/js/i18n.js
- [ ] **L2586** `js-expr:?`: `<div class="am-rec-reason">${escapeHTML(item.reason)}</div>` -> Replace with t('upload_div_class_am_rec_reason') and add "upload_div_class_am_rec_reason" to main/js/i18n.js
- [ ] **L2638** `js-expr:?`: `Discovery Only` -> Replace with t('upload_discovery_only') and add "upload_discovery_only" to main/js/i18n.js
- [ ] **L2638** `js-expr::`: `Comfort Zone` -> Replace with t('upload_comfort_zone') and add "upload_comfort_zone" to main/js/i18n.js
- [ ] **L2804** `js-expr:return`: `<section class="am-new-shelf am-new-shelf--songs" data-shelf-idx="${sIdx}"> ${sec.title ?` -> Replace with t('upload_section_class_am_new_shelf') and add "upload_section_class_am_new_shelf" to main/js/i18n.js
- [ ] **L2818** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L2821** `js-expr:return`: `<div class="am-new-song-row animate-fade" data-type="${item.type}" data-id="${item.id}" data-idx=...` -> Replace with t('upload_div_class_am_new_song') and add "upload_div_class_am_new_song" to main/js/i18n.js
- [ ] **L2845** `js-expr:return`: `<section class="am-new-shelf" data-shelf-idx="${sIdx}"> ${sec.title ?` -> Replace with t('upload_section_class_am_new_shelf') and add "upload_section_class_am_new_shelf" to main/js/i18n.js
- [ ] **L2859** `js-expr:||`: `Release` -> Replace with t('upload_release') and add "upload_release" to main/js/i18n.js
- [ ] **L2862** `js-expr:return`: `<div class="am-new-media-card animate-fade" data-type="${item.type}" data-id="${item.id}" data-id...` -> Replace with t('upload_div_class_am_new_media') and add "upload_div_class_am_new_media" to main/js/i18n.js
- [ ] **L2961** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-type="${item.itemType}" data-id="${item.id}...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L3278** `js-expr:return`: `<div class="am-sidebar-playlist-item" data-id="${p.id}"> <img src="${cleanArtworkUrl(firstArt, 60...` -> Replace with t('upload_div_class_am_sidebar_playlist') and add "upload_div_class_am_sidebar_playlist" to main/js/i18n.js
- [ ] **L3370** `js-expr:?`: `Editorial` -> Replace with t('upload_editorial') and add "upload_editorial" to main/js/i18n.js
- [ ] **L3370** `js-expr::`: `Genre` -> Replace with t('upload_genre') and add "upload_genre" to main/js/i18n.js
- [ ] **L3420** `js-expr:?`: `am-category-bg am-category-bg--brand` -> Replace with t('upload_am_category_bg_am_category') and add "upload_am_category_bg_am_category" to main/js/i18n.js
- [ ] **L3422** `js-expr:return`: `<div class="am-category-card animate-fade" data-curator="${escapeHTML(card.id)}" data-type="${esc...` -> Replace with t('upload_div_class_am_category_card') and add "upload_div_class_am_category_card" to main/js/i18n.js
- [ ] **L3556** `js-expr:||`: `Search` -> Replace with t('upload_search') and add "upload_search" to main/js/i18n.js
- [ ] **L3557** `js-expr:?`: `Song • ${extra.artistName}` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L3557** `js-expr::`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L3558** `js-expr:?`: `Album • ${extra.artistName}` -> Replace with t('upload_album') and add "upload_album" to main/js/i18n.js
- [ ] **L3558** `js-expr::`: `Album` -> Replace with t('upload_album') and add "upload_album" to main/js/i18n.js
- [ ] **L3694** `js-expr:return`: `<button type="button" class="am-suggest-lockup" role="option" data-lockup-idx="${i}"> <img src="$...` -> Replace with t('upload_button_type_button_class_am') and add "upload_button_type_button_class_am" to main/js/i18n.js
- [ ] **L3995** `js-expr:return`: `<div class="am-song-row-item animate-fade" data-id="${s.id}" data-idx="${i}"> <div class="am-song...` -> Replace with t('upload_div_class_am_song_row') and add "upload_div_class_am_song_row" to main/js/i18n.js
- [ ] **L4091** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${alb.id}"> <img src="${cleanArtworkUrl...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L4123** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${pl.id}"> <img src="${cleanArtworkUrl(...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L4152** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${vid.id}"> <img src="${cleanArtworkUrl...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L4182** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${st.id}"> <img src="${cleanArtworkUrl(...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L4204** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${rl.id}" data-name="${escapeHTML(attr....` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L4232** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${cr.id}" data-name="${escapeHTML(attr....` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L4295** `js-expr:||`: `Music Video` -> Replace with t('upload_music_video') and add "upload_music_video" to main/js/i18n.js
- [ ] **L4503** `js-expr:||`: `Album` -> Replace with t('upload_album') and add "upload_album" to main/js/i18n.js
- [ ] **L4523** `js-expr:?`: `<span class="am-album-artist-sep">, </span>` -> Replace with t('upload_span_class_am_album_artist') and add "upload_span_class_am_album_artist" to main/js/i18n.js
- [ ] **L4524** `js-expr::`: `<a href="javascript:void(0)" class="am-album-artist-link" data-artist-id="${escapeHTML(String(art...` -> Replace with t('upload_a_href_javascript_void_0') and add "upload_a_href_javascript_void_0" to main/js/i18n.js
- [ ] **L4544** `js-expr:||`: `Music` -> Replace with t('upload_music') and add "upload_music" to main/js/i18n.js
- [ ] **L4590** `js-expr:?`: `<video src="${cleanMediaUrl(videoUrl)}" crossorigin="anonymous" autoplay loop muted playsinline p...` -> Replace with t('upload_video_src_crossorigin_anonymous_autoplay') and add "upload_video_src_crossorigin_anonymous_autoplay" to main/js/i18n.js
- [ ] **L4590** `js-expr::`: `<img src="${cleanArtworkUrl(artUrl, 600, 600)}" referrerpolicy="no-referrer" class="am-album-cove...` -> Replace with t('upload_img_src_referrerpolicy_no_referrer') and add "upload_img_src_referrerpolicy_no_referrer" to main/js/i18n.js
- [ ] **L4598** `js-expr:?`: `<span class="am-album-meta-badges">${traitBadges.join('')}</span>` -> Replace with t('upload_span_class_am_album_meta') and add "upload_span_class_am_album_meta" to main/js/i18n.js
- [ ] **L4601** `js-expr:?`: `<div class="am-album-editorial-inline" id="album-editorial-inline"> <p class="am-album-editorial-...` -> Replace with t('upload_div_class_am_album_editorial') and add "upload_div_class_am_album_editorial" to main/js/i18n.js
- [ ] **L4716** `js-expr:?`: `<h2 class="am-notes-modal-sub">${escapeHTML(subLine)}</h2>` -> Replace with t('upload_h2_class_am_notes_modal') and add "upload_h2_class_am_notes_modal" to main/js/i18n.js
- [ ] **L4799** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L4799** `js-expr:||`: `Unknown` -> Replace with t('upload_unknown') and add "upload_unknown" to main/js/i18n.js
- [ ] **L4802** `js-expr:?`: `<div class="am-track-artist-sub am-track-artist-sub-am">${escapeHTML(tItem.artistName)}</div>` -> Replace with t('upload_div_class_am_track_artist') and add "upload_div_class_am_track_artist" to main/js/i18n.js
- [ ] **L4816** `js-expr:return`: `<div class="am-album-disc-header">Disc ${discNum}</div>${discRows}` -> Replace with t('upload_div_class_am_album_disc') and add "upload_div_class_am_album_disc" to main/js/i18n.js
- [ ] **L5015** `js-expr:return`: `<div class="am-standard-media-card am-am-card animate-fade" data-card-type="album" data-id="${alb...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5030** `js-expr:return`: `<div class="am-standard-media-card am-am-card am-playlist-card animate-fade" data-card-type="play...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5044** `js-expr:return`: `<div class="am-standard-media-card am-video-card-item am-am-video-card animate-fade" data-card-ty...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5504** `js-expr:||`: `Music` -> Replace with t('upload_music') and add "upload_music" to main/js/i18n.js
- [ ] **L5522** `js-expr:||`: `Latest Release` -> Replace with t('upload_latest_release') and add "upload_latest_release" to main/js/i18n.js
- [ ] **L5523** `js-expr:?`: `1 song` -> Replace with t('upload_1_song') and add "upload_1_song" to main/js/i18n.js
- [ ] **L5523** `js-expr::`: `${lrAttr.trackCount} songs` -> Replace with t('upload_songs') and add "upload_songs" to main/js/i18n.js
- [ ] **L5523** `js-expr::`: `Single` -> Replace with t('upload_single') and add "upload_single" to main/js/i18n.js
- [ ] **L5555** `js-expr:return`: `<div class="am-artist-song-card am-artist-song-card-am animate-fade" data-id="${s.id}" data-idx="...` -> Replace with t('upload_div_class_am_artist_song') and add "upload_div_class_am_artist_song" to main/js/i18n.js
- [ ] **L5583** `js-expr:return`: `<div class="am-standard-media-card am-am-card animate-fade" data-id="${alb.id}"> <img src="${art}...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5602** `js-expr:return`: `<div class="am-standard-media-card am-essential-card animate-fade" data-id="${alb.id}"> <img src=...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5617** `js-expr:return`: `<div class="am-standard-media-card am-am-card am-playlist-card animate-fade" data-id="${pl.id}"> ...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5631** `js-expr:return`: `<div class="am-standard-media-card am-video-card-item am-am-video-card animate-fade" data-id="${v...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5646** `js-expr:return`: `<div class="am-standard-media-card am-artist-card-item am-similar-artist-card animate-fade" data-...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5657** `js-expr:||`: `Artist Post` -> Replace with t('upload_artist_post') and add "upload_artist_post" to main/js/i18n.js
- [ ] **L5659** `js-expr:return`: `<div class="am-standard-media-card am-post-card-item animate-fade" data-id="${post.id}" data-url=...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5716** `js-expr:?`: `<img src="${logoUrl}" class="am-artist-logo-img" alt="${safeTitleEsc}" onerror="this.outerHTML='<...` -> Replace with t('upload_img_src_class_am_artist') and add "upload_img_src_class_am_artist" to main/js/i18n.js
- [ ] **L5717** `js-expr::`: `<h1 class="am-artist-pc-hero-title">${safeTitleEsc}</h1>` -> Replace with t('upload_h1_class_am_artist_pc') and add "upload_h1_class_am_artist_pc" to main/js/i18n.js
- [ ] **L5812** `js-expr:?`: `<div class="am-artist-hero-backdrop-blur" style="background-image: url('${artistPhoto}');"></div>...` -> Replace with t('upload_div_class_am_artist_hero') and add "upload_div_class_am_artist_hero" to main/js/i18n.js
- [ ] **L5857** `js-expr:||`: `${displayName} Live` -> Replace with t('upload_live') and add "upload_live" to main/js/i18n.js
- [ ] **L5869** `js-expr:return`: `<div class="am-standard-media-card am-concert-card animate-fade" data-url="${escapeHTML(concertUr...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L5888** `js-expr:?`: `<div class="am-artist-ambient-canvas-blur" style="background-image: url('${artistPhoto}');"></div...` -> Replace with t('upload_div_class_am_artist_ambient') and add "upload_div_class_am_artist_ambient" to main/js/i18n.js
- [ ] **L5907** `js-expr:||`: `Top Songs` -> Replace with t('upload_top_songs') and add "upload_top_songs" to main/js/i18n.js
- [ ] **L6007** `js-expr:?`: `<!-- Live Albums Shelf --> <div class="am-search-section" style="margin-top: 34px;"> <div class="...` -> Replace with t('upload_live_albums_shelf_div_class') and add "upload_live_albums_shelf_div_class" to main/js/i18n.js
- [ ] **L6161** `js-expr:?`: `<div class="am-about-sheet-meta-grid"> ${bornLabel ?` -> Replace with t('upload_div_class_am_about_sheet') and add "upload_div_class_am_about_sheet" to main/js/i18n.js
- [ ] **L6347** `js-expr:||`: `Top Song` -> Replace with t('upload_top_song') and add "upload_top_song" to main/js/i18n.js
- [ ] **L6519** `js-expr:||`: `Top Song` -> Replace with t('upload_top_song') and add "upload_top_song" to main/js/i18n.js
- [ ] **L6542** `js-expr:||`: `Record Label` -> Replace with t('upload_record_label') and add "upload_record_label" to main/js/i18n.js
- [ ] **L6588** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${alb.id}" style="cursor: pointer;"> <i...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L6610** `js-expr:return`: `<div class="am-label-latest-item" data-id="${alb.id}" style="display: flex; align-items: center; ...` -> Replace with t('upload_div_class_am_label_latest') and add "upload_div_class_am_label_latest" to main/js/i18n.js
- [ ] **L6662** `js-expr:?`: `<div style="width: 100%; height: 300px; max-height: 34vw; min-height: 180px; border-radius: 12px;...` -> Replace with t('upload_div_style_width_100_height') and add "upload_div_style_width_100_height" to main/js/i18n.js
- [ ] **L6710** `js-expr:||`: `Curator` -> Replace with t('upload_curator') and add "upload_curator" to main/js/i18n.js
- [ ] **L6750** `js-expr:return`: `<div class="am-standard-media-card animate-fade" data-id="${pl.id}"> <img src="${art}" loading="l...` -> Replace with t('upload_div_class_am_standard_media') and add "upload_div_class_am_standard_media" to main/js/i18n.js
- [ ] **L6757** `js-expr:||`: `<p class="am-empty-msg">No playlists found for this curator.</p>` -> Replace with t('upload_p_class_am_empty_msg') and add "upload_p_class_am_empty_msg" to main/js/i18n.js
- [ ] **L6771** `js-expr:?`: `<div class="am-album-editorial-card" style="margin: 24px 0; padding: 18px 20px; border-radius: 12...` -> Replace with t('upload_div_class_am_album_editorial') and add "upload_div_class_am_album_editorial" to main/js/i18n.js
- [ ] **L6853** `js-expr:||`: `Playlist` -> Replace with t('upload_playlist') and add "upload_playlist" to main/js/i18n.js
- [ ] **L6858** `js-expr:||`: `Apple Music` -> Replace with t('upload_apple_music') and add "upload_apple_music" to main/js/i18n.js
- [ ] **L6879** `js-expr:||`: `Unknown` -> Replace with t('upload_unknown') and add "upload_unknown" to main/js/i18n.js
- [ ] **L6956** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L6956** `js-expr:||`: `Unknown` -> Replace with t('upload_unknown') and add "upload_unknown" to main/js/i18n.js
- [ ] **L6987** `js-expr:?`: `<video src="${cleanMediaUrl(motionVideoUrl)}" autoplay loop muted playsinline class="am-album-cov...` -> Replace with t('upload_video_src_autoplay_loop_muted') and add "upload_video_src_autoplay_loop_muted" to main/js/i18n.js
- [ ] **L6989** `js-expr::`: `<img src="${artUrl}" referrerpolicy="no-referrer" class="am-album-cover" onerror="this.src='favic...` -> Replace with t('upload_img_src_referrerpolicy_no_referrer') and add "upload_img_src_referrerpolicy_no_referrer" to main/js/i18n.js
- [ ] **L6997** `js-expr:?`: `<a href="javascript:void(0)" class="am-album-artist-link" id="playlist-curator-link" data-curator...` -> Replace with t('upload_a_href_javascript_void_0') and add "upload_a_href_javascript_void_0" to main/js/i18n.js
- [ ] **L7000** `js-expr:?`: `<div class="am-album-editorial-inline"> <p class="am-album-editorial-text">${escapeHTML(descClean...` -> Replace with t('upload_div_class_am_album_editorial') and add "upload_div_class_am_album_editorial" to main/js/i18n.js
- [ ] **L7036** `js-expr:?`: `<div class="am-album-alternate-shelves"> <div class="am-search-section am-album-shelf-sec"> <div ...` -> Replace with t('upload_div_class_am_album_alternate') and add "upload_div_class_am_album_alternate" to main/js/i18n.js
- [ ] **L7255** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L7283** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L7323** `js-expr:||`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L7366** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L7367** `js-expr:||`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L7722** `js-expr:||`: `Creator` -> Replace with t('upload_creator') and add "upload_creator" to main/js/i18n.js
- [ ] **L7767** `js-expr:return`: `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" title="${escapeHTML(k)}" style="wi...` -> Replace with t('upload_a_href_target_blank_rel') and add "upload_a_href_target_blank_rel" to main/js/i18n.js
- [ ] **L7793** `js-expr:?`: `<div style="max-width:460px;font-size:0.92rem;line-height:1.45;color:#d0d0d4;margin-bottom:16px;f...` -> Replace with t('upload_div_style_max_width_460px') and add "upload_div_style_max_width_460px" to main/js/i18n.js
- [ ] **L7800** `js-expr:?`: `<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-bottom:8px;"> ${soc...` -> Replace with t('upload_div_style_display_flex_gap') and add "upload_div_style_display_flex_gap" to main/js/i18n.js
- [ ] **L7916** `js-expr:||`: `Track ${sId}` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L7951** `js-expr:?`: `Makes` -> Replace with t('upload_makes') and add "upload_makes" to main/js/i18n.js
- [ ] **L7951** `js-expr::`: `Uploads` -> Replace with t('upload_uploads') and add "upload_uploads" to main/js/i18n.js
- [ ] **L7962** `js-expr:||`: `Track ${sId}` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L7972** `js-expr:return`: `<div class="profile-multi-stack-container" data-song-id="${escapeHTML(sId)}" style="position:rela...` -> Replace with t('upload_div_class_profile_multi_stack') and add "upload_div_class_profile_multi_stack" to main/js/i18n.js
- [ ] **L8031** `js-expr:return`: `<div class="profile-song-card" data-song-id="${escapeHTML(sId)}" style="display:flex;align-items:...` -> Replace with t('upload_div_class_profile_song_card') and add "upload_div_class_profile_song_card" to main/js/i18n.js
- [ ] **L8274** `js-expr:?`: `); let path =` -> Replace with t('upload_let_path') and add "upload_let_path" to main/js/i18n.js
- [ ] **L8522** `js-expr:?`: `Remove Super-Favorite (★)` -> Replace with t('upload_remove_super_favorite') and add "upload_remove_super_favorite" to main/js/i18n.js
- [ ] **L8522** `js-expr::`: `Super-Favorite (★)` -> Replace with t('upload_super_favorite') and add "upload_super_favorite" to main/js/i18n.js
- [ ] **L8541** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L8542** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L8810** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L8811** `js-expr:||`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L8847** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L8867** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L8890** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L8915** `js-expr:?`: `Marked as Super-Favorite (2.5x)` -> Replace with t('upload_marked_as_super_favorite_2') and add "upload_marked_as_super_favorite_2" to main/js/i18n.js
- [ ] **L8915** `js-expr::`: `Removed Super-Favorite` -> Replace with t('upload_removed_super_favorite') and add "upload_removed_super_favorite" to main/js/i18n.js
- [ ] **L8923** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L8932** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L8941** `js-expr:||`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L9044** `js-expr:?`: `<span class="am-sidebar-pin-play" aria-hidden="true"><span class="am-svg-icon" style="--svg-url: ...` -> Replace with t('upload_span_class_am_sidebar_pin') and add "upload_span_class_am_sidebar_pin" to main/js/i18n.js
- [ ] **L9242** `js-expr:||`: `Playlist` -> Replace with t('upload_playlist') and add "upload_playlist" to main/js/i18n.js
- [ ] **L9269** `js-expr:||`: `Playlist` -> Replace with t('upload_playlist') and add "upload_playlist" to main/js/i18n.js
- [ ] **L9317** `js-expr:||`: `Track` -> Replace with t('upload_track') and add "upload_track" to main/js/i18n.js
- [ ] **L9438** `js-expr:||`: `Taylor Swift` -> Replace with t('upload_taylor_swift') and add "upload_taylor_swift" to main/js/i18n.js
- [ ] **L9452** `js-expr:return`: `<div class="am-suggested-song-row" data-id="${s.id}"> <img src="${art}" class="am-suggested-art" ...` -> Replace with t('upload_div_class_am_suggested_song') and add "upload_div_class_am_suggested_song" to main/js/i18n.js
- [ ] **L9687** `js-expr:||`: `Unknown` -> Replace with t('upload_unknown') and add "upload_unknown" to main/js/i18n.js
- [ ] **L9688** `js-expr:||`: `Unknown` -> Replace with t('upload_unknown') and add "upload_unknown" to main/js/i18n.js
- [ ] **L9690** `js-expr:return`: `<div class="trending-card animate-fade" data-index="${i}" data-id="${t.id || t.trackId || ''}"> <...` -> Replace with t('upload_div_class_trending_card_animate') and add "upload_div_class_trending_card_animate" to main/js/i18n.js
- [ ] **L9737** `js-expr:||`: `Unknown` -> Replace with t('upload_unknown') and add "upload_unknown" to main/js/i18n.js
- [ ] **L9738** `js-expr:||`: `Unknown Artist` -> Replace with t('upload_unknown_artist') and add "upload_unknown_artist" to main/js/i18n.js
- [ ] **L9789** `js-expr:||`: `Apple Music` -> Replace with t('upload_apple_music') and add "upload_apple_music" to main/js/i18n.js
- [ ] **L9817** `js-expr:?`: `<img src="${cleanArtworkUrl(t.artwork_url, 60, 60)}" class="am-song-row-art" loading="lazy" refer...` -> Replace with t('upload_img_src_class_am_song') and add "upload_img_src_class_am_song" to main/js/i18n.js
- [ ] **L9822** `js-expr:?`: `<span class="am-explicit-tag">E</span>` -> Replace with t('upload_span_class_am_explicit_tag') and add "upload_span_class_am_explicit_tag" to main/js/i18n.js
- [ ] **L9833** `js-expr:?`: `<video class="am-playlist-mob-video-bg" autoplay loop muted playsinline poster="${art}"> <source ...` -> Replace with t('upload_video_class_am_playlist_mob') and add "upload_video_class_am_playlist_mob" to main/js/i18n.js
- [ ] **L9837** `js-expr::`: `<div class="am-playlist-mob-img-bg" style="background-image: url('${art}');"></div>` -> Replace with t('upload_div_class_am_playlist_mob') and add "upload_div_class_am_playlist_mob" to main/js/i18n.js
- [ ] **L9877** `js-expr:?`: `<div class="am-playlist-mob-desc"> "${escapeHTML(description.replace(/<[^>]*>/g, ''))}" </div>` -> Replace with t('upload_div_class_am_playlist_mob') and add "upload_div_class_am_playlist_mob" to main/js/i18n.js
- [ ] **L9897** `js-expr:?`: `<video class="am-playlist-square-video" autoplay loop muted playsinline poster="${art}"> <source ...` -> Replace with t('upload_video_class_am_playlist_square') and add "upload_video_class_am_playlist_square" to main/js/i18n.js
- [ ] **L9901** `js-expr::`: `<img src="${art}" class="am-playlist-cover-art" onerror="this.src='favicon.svg'" alt="">` -> Replace with t('upload_img_src_class_am_playlist') and add "upload_img_src_class_am_playlist" to main/js/i18n.js
- [ ] **L9909** `js-expr:?`: `<p class="am-playlist-desktop-desc">${escapeHTML(description.replace(/<[^>]*>/g, ''))}</p>` -> Replace with t('upload_p_class_am_playlist_desktop') and add "upload_p_class_am_playlist_desktop" to main/js/i18n.js
- [ ] **L10090** `js-expr:return`: `<div class="am-suggested-song-row" data-id="${s.id}"> <img src="${art}" class="am-suggested-art" ...` -> Replace with t('upload_div_class_am_suggested_song') and add "upload_div_class_am_suggested_song" to main/js/i18n.js
- [ ] **L10232** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L10233** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L10234** `js-expr:||`: `Song` -> Replace with t('upload_song') and add "upload_song" to main/js/i18n.js
- [ ] **L10235** `js-expr:||`: `Unknown Artist` -> Replace with t('upload_unknown_artist') and add "upload_unknown_artist" to main/js/i18n.js
- [ ] **L10236** `js-expr:||`: `Unknown Artist` -> Replace with t('upload_unknown_artist') and add "upload_unknown_artist" to main/js/i18n.js
- [ ] **L10298** `js-expr:?`: `<span style="color: #30d158; font-weight: 700;">[UP]</span>` -> Replace with t('upload_span_style_color_30d158_font') and add "upload_span_style_color_30d158_font" to main/js/i18n.js
- [ ] **L10300** `js-expr:?`: `<span style="color: #8e8e93;">(${escapeHTML(ep.provider)})</span>` -> Replace with t('upload_span_style_color_8e8e93_span') and add "upload_span_style_color_8e8e93_span" to main/js/i18n.js
- [ ] **L10301** `js-expr:?`: `<br>&nbsp;&nbsp;&nbsp;&nbsp;↳ <span style="color: #ffd60a;">${escapeHTML(ep.details)}</span>` -> Replace with t('upload_br_nbsp_nbsp_nbsp_nbsp') and add "upload_br_nbsp_nbsp_nbsp_nbsp" to main/js/i18n.js
- [ ] **L10302** `js-expr:return`: `<div style="margin-bottom: 8px;"> <span style="color: #64d2ff;">${escapeHTML(path.padEnd(14, ' ')...` -> Replace with t('upload_div_style_margin_bottom_8px') and add "upload_div_style_margin_bottom_8px" to main/js/i18n.js
- [ ] **L10469** `js-expr:return`: `<div class="am-empty-state"> <div class="am-empty-state-icon">${EMPTY_STATE_ICONS[icon] || EMPTY_...` -> Replace with t('upload_div_class_am_empty_state') and add "upload_div_class_am_empty_state" to main/js/i18n.js
- [ ] **L10519** `js-expr:?`: `${prefix}: ${title} by ${artist}` -> Replace with t('upload_by') and add "upload_by" to main/js/i18n.js
- [ ] **L10602** `js-expr:?`: `Done` -> Replace with t('upload_done') and add "upload_done" to main/js/i18n.js
- [ ] **L10602** `js-expr::`: `Next` -> Replace with t('upload_next') and add "upload_next" to main/js/i18n.js
- [ ] **L3559** `js-var:subtitle`: `Artist` -> Replace with t('upload_artist') and add "upload_artist" to main/js/i18n.js
- [ ] **L3560** `js-var:subtitle`: `Record Label` -> Replace with t('upload_record_label') and add "upload_record_label" to main/js/i18n.js
- [ ] **L3561** `js-var:subtitle`: `Playlist` -> Replace with t('upload_playlist') and add "upload_playlist" to main/js/i18n.js

### `js/user-profile.js` (78)

- [ ] **L1299** `js-dom:.textContent`: `Create your account` -> Replace with t('user_profile_create_your_account') and add "user_profile_create_your_account" to main/js/i18n.js
- [ ] **L1300** `js-dom:.textContent`: `Set up your LyricsFlow account to sync your library.` -> Replace with t('user_profile_set_up_your_lyricsflow_account') and add "user_profile_set_up_your_lyricsflow_account" to main/js/i18n.js
- [ ] **L1302** `js-dom:.textContent`: `Sign in to your account` -> Replace with t('user_profile_sign_in_to_your_account') and add "user_profile_sign_in_to_your_account" to main/js/i18n.js
- [ ] **L1303** `js-dom:.textContent`: `Continue to LyricsFlow to sync your library and lyrics.` -> Replace with t('user_profile_continue_to_lyricsflow_to_sync') and add "user_profile_continue_to_lyricsflow_to_sync" to main/js/i18n.js
- [ ] **L1566** `js-dom:.textContent`: `Magic link sent to ${maskEmailAddress(email)}. Check your inbox to sign in.` -> Replace with t('user_profile_magic_link_sent_to_check') and add "user_profile_magic_link_sent_to_check" to main/js/i18n.js
- [ ] **L1624** `js-dom:.textContent`: `Resend code in ${countdown}s` -> Replace with t('user_profile_resend_code_in_s') and add "user_profile_resend_code_in_s" to main/js/i18n.js
- [ ] **L1631** `js-dom:.textContent`: `Resend code` -> Replace with t('user_profile_resend_code') and add "user_profile_resend_code" to main/js/i18n.js
- [ ] **L1633** `js-dom:.textContent`: `Resend code in ${countdown}s` -> Replace with t('user_profile_resend_code_in_s') and add "user_profile_resend_code_in_s" to main/js/i18n.js
- [ ] **L1644** `js-dom:.textContent`: `Check your email` -> Replace with t('user_profile_check_your_email') and add "user_profile_check_your_email" to main/js/i18n.js
- [ ] **L1765** `js-dom:.textContent`: `Resend code` -> Replace with t('user_profile_resend_code') and add "user_profile_resend_code" to main/js/i18n.js
- [ ] **L1646** `js-dom:createTextNode`: `We sent a 6-digit code to` -> Replace with t('user_profile_we_sent_a_6_digit') and add "user_profile_we_sent_a_6_digit" to main/js/i18n.js
- [ ] **L1119** `js-template-html`: `Continue with Google` -> Replace with t('user_profile_continue_with_google') and add "user_profile_continue_with_google" to main/js/i18n.js
- [ ] **L1123** `js-template-html`: `Continue with Discord` -> Replace with t('user_profile_continue_with_discord') and add "user_profile_continue_with_discord" to main/js/i18n.js
- [ ] **L1127** `js-template-html`: `Continue as guest` -> Replace with t('user_profile_continue_as_guest') and add "user_profile_continue_as_guest" to main/js/i18n.js
- [ ] **L1131** `js-template-html`: `or continue with email` -> Replace with t('user_profile_or_continue_with_email') and add "user_profile_or_continue_with_email" to main/js/i18n.js
- [ ] **L1182** `js-template-html`: `Continue` -> Replace with t('user_profile_continue') and add "user_profile_continue" to main/js/i18n.js
- [ ] **L1198** `js-template-html`: `Verify code` -> Replace with t('user_profile_verify_code') and add "user_profile_verify_code" to main/js/i18n.js
- [ ] **L1203** `js-template-html`: `Didn't get a code?` -> Replace with t('user_profile_didn_t_get_a_code') and add "user_profile_didn_t_get_a_code" to main/js/i18n.js
- [ ] **L1218** `js-template-html`: `Send magic link` -> Replace with t('user_profile_send_magic_link') and add "user_profile_send_magic_link" to main/js/i18n.js
- [ ] **L1230** `js-template-html`: `Don't have an account?` -> Replace with t('user_profile_don_t_have_an_account') and add "user_profile_don_t_have_an_account" to main/js/i18n.js
- [ ] **L2707** `js-template-html`: `Profile` -> Replace with t('user_profile_profile') and add "user_profile_profile" to main/js/i18n.js
- [ ] **L2721** `js-template-html`: `Upload` -> Replace with t('user_profile_upload') and add "user_profile_upload" to main/js/i18n.js
- [ ] **L1106** `js-template-attr:alt`: `LyricsFlow` -> Replace with t('user_profile_lyricsflow') and add "user_profile_lyricsflow" to main/js/i18n.js
- [ ] **L1134** `js-template-attr:aria-label`: `Sign-in method` -> Replace with t('user_profile_sign_in_method') and add "user_profile_sign_in_method" to main/js/i18n.js
- [ ] **L1144** `js-template-attr:placeholder`: `Your name (optional)` -> Replace with t('user_profile_your_name_optional') and add "user_profile_your_name_optional" to main/js/i18n.js
- [ ] **L1149** `js-template-attr:placeholder`: `name@example.com` -> Replace with t('user_profile_name_example_com') and add "user_profile_name_example_com" to main/js/i18n.js
- [ ] **L1159** `js-template-attr:placeholder`: `Enter your password` -> Replace with t('user_profile_enter_your_password') and add "user_profile_enter_your_password" to main/js/i18n.js
- [ ] **L1160** `js-template-attr:aria-label`: `Show password` -> Replace with t('user_profile_show_password') and add "user_profile_show_password" to main/js/i18n.js
- [ ] **L1178** `js-template-attr:placeholder`: `name@example.com` -> Replace with t('user_profile_name_example_com') and add "user_profile_name_example_com" to main/js/i18n.js
- [ ] **L1188** `js-template-attr:aria-label`: `6-digit verification code` -> Replace with t('user_profile_6_digit_verification_code') and add "user_profile_6_digit_verification_code" to main/js/i18n.js
- [ ] **L1189** `js-template-attr:aria-label`: `Digit 1 of 6` -> Replace with t('user_profile_digit_1_of_6') and add "user_profile_digit_1_of_6" to main/js/i18n.js
- [ ] **L1190** `js-template-attr:aria-label`: `Digit 2 of 6` -> Replace with t('user_profile_digit_2_of_6') and add "user_profile_digit_2_of_6" to main/js/i18n.js
- [ ] **L1191** `js-template-attr:aria-label`: `Digit 3 of 6` -> Replace with t('user_profile_digit_3_of_6') and add "user_profile_digit_3_of_6" to main/js/i18n.js
- [ ] **L1192** `js-template-attr:aria-label`: `Digit 4 of 6` -> Replace with t('user_profile_digit_4_of_6') and add "user_profile_digit_4_of_6" to main/js/i18n.js
- [ ] **L1193** `js-template-attr:aria-label`: `Digit 5 of 6` -> Replace with t('user_profile_digit_5_of_6') and add "user_profile_digit_5_of_6" to main/js/i18n.js
- [ ] **L1194** `js-template-attr:aria-label`: `Digit 6 of 6` -> Replace with t('user_profile_digit_6_of_6') and add "user_profile_digit_6_of_6" to main/js/i18n.js
- [ ] **L1214** `js-template-attr:placeholder`: `name@example.com` -> Replace with t('user_profile_name_example_com') and add "user_profile_name_example_com" to main/js/i18n.js
- [ ] **L2035** `js-template-attr:title`: `Close` -> Replace with t('user_profile_close') and add "user_profile_close" to main/js/i18n.js
- [ ] **L2036** `js-template-attr:title`: `Minimize` -> Replace with t('user_profile_minimize') and add "user_profile_minimize" to main/js/i18n.js
- [ ] **L2037** `js-template-attr:title`: `Maximize` -> Replace with t('user_profile_maximize') and add "user_profile_maximize" to main/js/i18n.js
- [ ] **L2129** `js-template-attr:alt`: `Avatar` -> Replace with t('user_profile_avatar') and add "user_profile_avatar" to main/js/i18n.js
- [ ] **L2700** `js-template-attr:placeholder`: `Search settings` -> Replace with t('user_profile_search_settings') and add "user_profile_search_settings" to main/js/i18n.js
- [ ] **L2701** `js-template-attr:aria-label`: `Clear search` -> Replace with t('user_profile_clear_search') and add "user_profile_clear_search" to main/js/i18n.js
- [ ] **L2710** `js-template-attr:alt`: `Profile avatar` -> Replace with t('user_profile_profile_avatar') and add "user_profile_profile_avatar" to main/js/i18n.js
- [ ] **L2715** `js-template-attr:aria-label`: `Choose preset avatar ${i + 1}` -> Replace with t('user_profile_choose_preset_avatar') and add "user_profile_choose_preset_avatar" to main/js/i18n.js
- [ ] **L231** `js-obj-prop:label`: `Dark Mode` -> Replace with t('user_profile_dark_mode') and add "user_profile_dark_mode" to main/js/i18n.js
- [ ] **L232** `js-obj-prop:label`: `Light Mode` -> Replace with t('user_profile_light_mode') and add "user_profile_light_mode" to main/js/i18n.js
- [ ] **L233** `js-obj-prop:label`: `OLED Dark` -> Replace with t('user_profile_oled_dark') and add "user_profile_oled_dark" to main/js/i18n.js
- [ ] **L237** `js-obj-prop:label`: `Lossless (ALAC)` -> Replace with t('user_profile_lossless_alac') and add "user_profile_lossless_alac" to main/js/i18n.js
- [ ] **L238** `js-obj-prop:label`: `Dolby Atmos / Spatial` -> Replace with t('user_profile_dolby_atmos_spatial') and add "user_profile_dolby_atmos_spatial" to main/js/i18n.js
- [ ] **L239** `js-obj-prop:label`: `High Quality (AAC 256k)` -> Replace with t('user_profile_high_quality_aac_256k') and add "user_profile_high_quality_aac_256k" to main/js/i18n.js
- [ ] **L2640** `js-obj-prop:title`: `Settings` -> Replace with t('user_profile_settings') and add "user_profile_settings" to main/js/i18n.js
- [ ] **L74** `js-expr::`: `User` -> Replace with t('user_profile_user') and add "user_profile_user" to main/js/i18n.js
- [ ] **L526** `js-expr:?`: `class="${className}"` -> Replace with t('user_profile_class') and add "user_profile_class" to main/js/i18n.js
- [ ] **L527** `js-expr:return`: `<svg${cls} viewBox="0 0 256 256" width="${size}" height="${size}" fill="none" stroke="currentColo...` -> Replace with t('user_profile_svg_viewbox_0_0_256') and add "user_profile_svg_viewbox_0_0_256" to main/js/i18n.js
- [ ] **L1384** `js-expr:?`: `At least 6 characters` -> Replace with t('user_profile_at_least_6_characters') and add "user_profile_at_least_6_characters" to main/js/i18n.js
- [ ] **L1384** `js-expr::`: `Enter your password` -> Replace with t('user_profile_enter_your_password') and add "user_profile_enter_your_password" to main/js/i18n.js
- [ ] **L1386** `js-expr:?`: `Create account` -> Replace with t('user_profile_create_account') and add "user_profile_create_account" to main/js/i18n.js
- [ ] **L1386** `js-expr::`: `Sign in` -> Replace with t('user_profile_sign_in') and add "user_profile_sign_in" to main/js/i18n.js
- [ ] **L1387** `js-expr:?`: `Already have an account?` -> Replace with t('user_profile_already_have_an_account') and add "user_profile_already_have_an_account" to main/js/i18n.js
- [ ] **L1387** `js-expr::`: `Don't have an account?` -> Replace with t('user_profile_don_t_have_an_account') and add "user_profile_don_t_have_an_account" to main/js/i18n.js
- [ ] **L1388** `js-expr:?`: `Sign in` -> Replace with t('user_profile_sign_in') and add "user_profile_sign_in" to main/js/i18n.js
- [ ] **L1388** `js-expr::`: `Create account` -> Replace with t('user_profile_create_account') and add "user_profile_create_account" to main/js/i18n.js
- [ ] **L1402** `js-expr:?`: `Show password` -> Replace with t('user_profile_show_password') and add "user_profile_show_password" to main/js/i18n.js
- [ ] **L1402** `js-expr::`: `Hide password` -> Replace with t('user_profile_hide_password') and add "user_profile_hide_password" to main/js/i18n.js
- [ ] **L1439** `js-expr:||`: `Yaseen Mohamed` -> Replace with t('user_profile_yaseen_mohamed') and add "user_profile_yaseen_mohamed" to main/js/i18n.js
- [ ] **L1445** `js-expr:||`: `Authentication failed. Please check your credentials.` -> Replace with t('user_profile_authentication_failed_please_check_your') and add "user_profile_authentication_failed_please_check_your" to main/js/i18n.js
- [ ] **L1571** `js-expr:||`: `Failed to send magic link.` -> Replace with t('user_profile_failed_to_send_magic_link') and add "user_profile_failed_to_send_magic_link" to main/js/i18n.js
- [ ] **L1761** `js-expr:||`: `Failed to send verification code.` -> Replace with t('user_profile_failed_to_send_verification_code') and add "user_profile_failed_to_send_verification_code" to main/js/i18n.js
- [ ] **L1812** `js-expr:||`: `Invalid verification code. Try again.` -> Replace with t('user_profile_invalid_verification_code_try_again') and add "user_profile_invalid_verification_code_try_again" to main/js/i18n.js
- [ ] **L1893** `js-expr:||`: `Unknown Song` -> Replace with t('user_profile_unknown_song') and add "user_profile_unknown_song" to main/js/i18n.js
- [ ] **L1894** `js-expr:||`: `Unknown Artist` -> Replace with t('user_profile_unknown_artist') and add "user_profile_unknown_artist" to main/js/i18n.js
- [ ] **L1969** `js-expr::`: `Music Fan` -> Replace with t('user_profile_music_fan') and add "user_profile_music_fan" to main/js/i18n.js
- [ ] **L1971** `js-expr::`: `Music Fan` -> Replace with t('user_profile_music_fan') and add "user_profile_music_fan" to main/js/i18n.js
- [ ] **L2690** `js-expr:||`: `Signed in` -> Replace with t('user_profile_signed_in') and add "user_profile_signed_in" to main/js/i18n.js
- [ ] **L2691** `js-expr:?`: `Guest session` -> Replace with t('user_profile_guest_session') and add "user_profile_guest_session" to main/js/i18n.js
- [ ] **L2691** `js-expr::`: `Local session` -> Replace with t('user_profile_local_session') and add "user_profile_local_session" to main/js/i18n.js
- [ ] **L2693** `js-expr:?`: `Library, loved tracks, and history sync automatically` -> Replace with t('user_profile_library_loved_tracks_and_history') and add "user_profile_library_loved_tracks_and_history" to main/js/i18n.js

### `js/ux-studio.js` (19)

- [ ] **L108** `js-dom:.textContent`: `${blurPx}px` -> Replace with t('ux_studio_px') and add "ux_studio_px" to main/js/i18n.js
- [ ] **L57** `js-dialog:showToast`: `Compact Library ${next ? 'Enabled' : 'Disabled'}` -> Replace with t('ux_studio_compact_library') and add "ux_studio_compact_library" to main/js/i18n.js
- [ ] **L137** `js-dialog:showToast`: `Spatial HRTF ${next ? 'On' : 'Off'}` -> Replace with t('ux_studio_spatial_hrtf') and add "ux_studio_spatial_hrtf" to main/js/i18n.js
- [ ] **L88** `js-template-html`: `Theme Studio` -> Replace with t('ux_studio_theme_studio') and add "ux_studio_theme_studio" to main/js/i18n.js
- [ ] **L93** `js-template-html`: `Glass Blur (` -> Replace with t('ux_studio_glass_blur') and add "ux_studio_glass_blur" to main/js/i18n.js
- [ ] **L94** `js-template-html`: `Surface Opacity (` -> Replace with t('ux_studio_surface_opacity') and add "ux_studio_surface_opacity" to main/js/i18n.js
- [ ] **L148** `js-template-attr:placeholder`: `Type a command... (Esc to close)` -> Replace with t('ux_studio_type_a_command_esc_to') and add "ux_studio_type_a_command_esc_to" to main/js/i18n.js
- [ ] **L129** `js-obj-prop:label`: `Open Theme Studio` -> Replace with t('ux_studio_open_theme_studio') and add "ux_studio_open_theme_studio" to main/js/i18n.js
- [ ] **L129** `js-obj-prop:hint`: `Customize accent & glass` -> Replace with t('ux_studio_customize_accent_glass') and add "ux_studio_customize_accent_glass" to main/js/i18n.js
- [ ] **L130** `js-obj-prop:label`: `Toggle Compact Library View` -> Replace with t('ux_studio_toggle_compact_library_view') and add "ux_studio_toggle_compact_library_view" to main/js/i18n.js
- [ ] **L130** `js-obj-prop:hint`: `Dense row layout` -> Replace with t('ux_studio_dense_row_layout') and add "ux_studio_dense_row_layout" to main/js/i18n.js
- [ ] **L131** `js-obj-prop:label`: `Import Local Music Folder` -> Replace with t('ux_studio_import_local_music_folder') and add "ux_studio_import_local_music_folder" to main/js/i18n.js
- [ ] **L131** `js-obj-prop:hint`: `FLAC / MP3 / M4A` -> Replace with t('ux_studio_flac_mp3_m4a') and add "ux_studio_flac_mp3_m4a" to main/js/i18n.js
- [ ] **L132** `js-obj-prop:label`: `Toggle Desktop Lyrics Overlay` -> Replace with t('ux_studio_toggle_desktop_lyrics_overlay') and add "ux_studio_toggle_desktop_lyrics_overlay" to main/js/i18n.js
- [ ] **L132** `js-obj-prop:hint`: `Click-through bar` -> Replace with t('ux_studio_click_through_bar') and add "ux_studio_click_through_bar" to main/js/i18n.js
- [ ] **L133** `js-obj-prop:label`: `Toggle Spatial HRTF Audio` -> Replace with t('ux_studio_toggle_spatial_hrtf_audio') and add "ux_studio_toggle_spatial_hrtf_audio" to main/js/i18n.js
- [ ] **L133** `js-obj-prop:hint`: `Web Audio 3D panner` -> Replace with t('ux_studio_web_audio_3d_panner') and add "ux_studio_web_audio_3d_panner" to main/js/i18n.js
- [ ] **L57** `js-expr:?`: `Enabled` -> Replace with t('ux_studio_enabled') and add "ux_studio_enabled" to main/js/i18n.js
- [ ] **L57** `js-expr::`: `Disabled` -> Replace with t('ux_studio_disabled') and add "ux_studio_disabled" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/index.html` (49)

- [ ] **L28** `html-attr:title`: `Close` -> Add data-i18n-title="index_close" and define "index_close" in main/js/i18n.js
- [ ] **L28** `html-attr:aria-label`: `Close` -> Add data-i18n-aria-label="index_close" and define "index_close" in main/js/i18n.js
- [ ] **L30** `html-attr:title`: `Minimize` -> Add data-i18n-title="index_minimize" and define "index_minimize" in main/js/i18n.js
- [ ] **L30** `html-attr:aria-label`: `Minimize` -> Add data-i18n-aria-label="index_minimize" and define "index_minimize" in main/js/i18n.js
- [ ] **L32** `html-attr:title`: `Maximize` -> Add data-i18n-title="index_maximize" and define "index_maximize" in main/js/i18n.js
- [ ] **L32** `html-attr:aria-label`: `Maximize` -> Add data-i18n-aria-label="index_maximize" and define "index_maximize" in main/js/i18n.js
- [ ] **L34** `html-attr:title`: `Pin window (Always on Top)` -> Add data-i18n-title="index_pin_window_always_on_top" and define "index_pin_window_always_on_top" in main/js/i18n.js
- [ ] **L34** `html-attr:aria-label`: `Pin window` -> Add data-i18n-aria-label="index_pin_window" and define "index_pin_window" in main/js/i18n.js
- [ ] **L38** `html-attr:title`: `Close fullscreen` -> Add data-i18n-title="index_close_fullscreen" and define "index_close_fullscreen" in main/js/i18n.js
- [ ] **L38** `html-attr:aria-label`: `Close fullscreen` -> Add data-i18n-aria-label="index_close_fullscreen" and define "index_close_fullscreen" in main/js/i18n.js
- [ ] **L43** `html-attr:title`: `Mini Player` -> Add data-i18n-title="index_mini_player" and define "index_mini_player" in main/js/i18n.js
- [ ] **L43** `html-attr:aria-label`: `Mini Player` -> Add data-i18n-aria-label="index_mini_player" and define "index_mini_player" in main/js/i18n.js
- [ ] **L54** `html-attr:title`: `Show artwork` -> Add data-i18n-title="index_show_artwork" and define "index_show_artwork" in main/js/i18n.js
- [ ] **L54** `html-attr:aria-label`: `Show artwork` -> Add data-i18n-aria-label="index_show_artwork" and define "index_show_artwork" in main/js/i18n.js
- [ ] **L57** `html-attr:alt`: `Album artwork` -> Add data-i18n-alt="index_album_artwork" and define "index_album_artwork" in main/js/i18n.js
- [ ] **L77** `html-attr:title`: `Explicit` -> Add data-i18n-title="index_explicit" and define "index_explicit" in main/js/i18n.js
- [ ] **L77** `html-attr:aria-label`: `Explicit` -> Add data-i18n-aria-label="index_explicit" and define "index_explicit" in main/js/i18n.js
- [ ] **L85** `html-attr:title`: `Favorite` -> Add data-i18n-title="index_favorite" and define "index_favorite" in main/js/i18n.js
- [ ] **L85** `html-attr:aria-label`: `Favorite` -> Add data-i18n-aria-label="index_favorite" and define "index_favorite" in main/js/i18n.js
- [ ] **L90** `html-attr:title`: `More options` -> Add data-i18n-title="index_more_options" and define "index_more_options" in main/js/i18n.js
- [ ] **L90** `html-attr:aria-label`: `More options` -> Add data-i18n-aria-label="index_more_options" and define "index_more_options" in main/js/i18n.js
- [ ] **L93** `html-attr:aria-label`: `Playback position` -> Add data-i18n-aria-label="index_playback_position" and define "index_playback_position" in main/js/i18n.js
- [ ] **L109** `html-attr:aria-label`: `Playback controls` -> Add data-i18n-aria-label="index_playback_controls" and define "index_playback_controls" in main/js/i18n.js
- [ ] **L110** `html-attr:aria-label`: `Shuffle` -> Add data-i18n-aria-label="index_shuffle" and define "index_shuffle" in main/js/i18n.js
- [ ] **L115** `html-attr:title`: `Previous track` -> Add data-i18n-title="index_previous_track" and define "index_previous_track" in main/js/i18n.js
- [ ] **L115** `html-attr:aria-label`: `Previous track` -> Add data-i18n-aria-label="index_previous_track" and define "index_previous_track" in main/js/i18n.js
- [ ] **L121** `html-attr:title`: `Next track` -> Add data-i18n-title="index_next_track" and define "index_next_track" in main/js/i18n.js
- [ ] **L121** `html-attr:aria-label`: `Next track` -> Add data-i18n-aria-label="index_next_track" and define "index_next_track" in main/js/i18n.js
- [ ] **L124** `html-attr:aria-label`: `Repeat` -> Add data-i18n-aria-label="index_repeat" and define "index_repeat" in main/js/i18n.js
- [ ] **L145** `html-attr:aria-label`: `Lyrics` -> Add data-i18n-aria-label="index_lyrics" and define "index_lyrics" in main/js/i18n.js
- [ ] **L162** `html-attr:aria-label`: `Up Next Queue` -> Add data-i18n-aria-label="index_up_next_queue" and define "index_up_next_queue" in main/js/i18n.js
- [ ] **L168** `html-attr:title`: `Pronunciation and Translation` -> Add data-i18n-title="index_pronunciation_and_translation" and define "index_pronunciation_and_translation" in main/js/i18n.js
- [ ] **L168** `html-attr:aria-label`: `Pronunciation and Translation` -> Add data-i18n-aria-label="index_pronunciation_and_translation" and define "index_pronunciation_and_translation" in main/js/i18n.js
- [ ] **L180** `html-attr:title`: `Hide lyrics` -> Add data-i18n-title="index_hide_lyrics" and define "index_hide_lyrics" in main/js/i18n.js
- [ ] **L180** `html-attr:aria-label`: `Hide lyrics` -> Add data-i18n-aria-label="index_hide_lyrics" and define "index_hide_lyrics" in main/js/i18n.js
- [ ] **L189** `html-attr:title`: `Playing Next` -> Add data-i18n-title="index_playing_next" and define "index_playing_next" in main/js/i18n.js
- [ ] **L189** `html-attr:aria-label`: `Playing Next` -> Add data-i18n-aria-label="index_playing_next" and define "index_playing_next" in main/js/i18n.js
- [ ] **L202** `html-attr:aria-label`: `Playback destination` -> Add data-i18n-aria-label="index_playback_destination" and define "index_playback_destination" in main/js/i18n.js
- [ ] **L212** `html-attr:aria-label`: `Playing Next` -> Add data-i18n-aria-label="index_playing_next" and define "index_playing_next" in main/js/i18n.js
- [ ] **L223** `html-attr:aria-label`: `Volume` -> Add data-i18n-aria-label="index_volume" and define "index_volume" in main/js/i18n.js
- [ ] **L240** `html-attr:aria-label`: `Custom Lyrics (TTML / LRC)` -> Add data-i18n-aria-label="index_custom_lyrics_ttml_lrc" and define "index_custom_lyrics_ttml_lrc" in main/js/i18n.js
- [ ] **L243** `html-attr:aria-label`: `Close` -> Add data-i18n-aria-label="index_close" and define "index_close" in main/js/i18n.js
- [ ] **L245** `html-attr:placeholder`: `Paste your TTML XML or synced LRC here...` -> Add data-i18n-placeholder="index_paste_your_ttml_xml_or" and define "index_paste_your_ttml_xml_or" in main/js/i18n.js
- [ ] **L76** `html-text:<h1>`: `No song playing` -> Add data-i18n="index_no_song_playing" to <h1> and define "index_no_song_playing" in main/js/i18n.js
- [ ] **L165** `html-text:<span>`: `Drop LRC, ELRC, QRC or TTML` -> Add data-i18n="index_drop_lrc_elrc_qrc_or" to <span> and define "index_drop_lrc_elrc_qrc_or" in main/js/i18n.js
- [ ] **L242** `html-text:<span>`: `Paste or Upload TTML / LRC` -> Add data-i18n="index_paste_or_upload_ttml_lrc" to <span> and define "index_paste_or_upload_ttml_lrc" in main/js/i18n.js
- [ ] **L247** `html-text:<button>`: `Upload File` -> Add data-i18n="index_upload_file" to <button> and define "index_upload_file" in main/js/i18n.js
- [ ] **L248** `html-text:<button>`: `Use API` -> Add data-i18n="index_use_api" to <button> and define "index_use_api" in main/js/i18n.js
- [ ] **L249** `html-text:<button>`: `Apply Lyrics` -> Add data-i18n="index_apply_lyrics" to <button> and define "index_apply_lyrics" in main/js/i18n.js

### `vendor/yourlyrics/src/renderer/lyrics/index.js` (1)

- [ ] **L3248** `js-template-html`: `Automatically created pronunciation` -> Replace with t('index_automatically_created_pronunciation') and add "index_automatically_created_pronunciation" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/lyrics/share-image.js` (1)

- [ ] **L24** `js-expr:return`: `800 ${LYRIC_FONT_SIZE}px ${family}` -> Replace with t('share_image_800_px') and add "share_image_800_px" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/lyricsflow-bridge.js` (26)

- [ ] **L486** `js-dom:.title`: `Fullscreen` -> Replace with t('lyricsflow_bridge_fullscreen') and add "lyricsflow_bridge_fullscreen" to main/js/i18n.js
- [ ] **L485** `js-attr:aria-label`: `Fullscreen video` -> Replace with t('lyricsflow_bridge_fullscreen_video') and add "lyricsflow_bridge_fullscreen_video" to main/js/i18n.js
- [ ] **L61** `js-obj-prop:title`: `Unknown Track` -> Replace with t('lyricsflow_bridge_unknown_track') and add "lyricsflow_bridge_unknown_track" to main/js/i18n.js
- [ ] **L562** `js-obj-prop:title`: `No song playing` -> Replace with t('lyricsflow_bridge_no_song_playing') and add "lyricsflow_bridge_no_song_playing" to main/js/i18n.js
- [ ] **L1445** `js-obj-prop:text`: `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata"><body><div>$...` -> Replace with t('lyricsflow_bridge_tt_xmlns_http_www_w3') and add "lyricsflow_bridge_tt_xmlns_http_www_w3" to main/js/i18n.js
- [ ] **L62** `js-expr:||`: `Unknown Track` -> Replace with t('lyricsflow_bridge_unknown_track') and add "lyricsflow_bridge_unknown_track" to main/js/i18n.js
- [ ] **L88** `js-expr:||`: `Lossless (ALAC)` -> Replace with t('lyricsflow_bridge_lossless_alac') and add "lyricsflow_bridge_lossless_alac" to main/js/i18n.js
- [ ] **L114** `js-expr:||`: `Lossless (ALAC)` -> Replace with t('lyricsflow_bridge_lossless_alac') and add "lyricsflow_bridge_lossless_alac" to main/js/i18n.js
- [ ] **L712** `js-expr:?`: `Remove from Favorites` -> Replace with t('lyricsflow_bridge_remove_from_favorites') and add "lyricsflow_bridge_remove_from_favorites" to main/js/i18n.js
- [ ] **L712** `js-expr::`: `Favorite` -> Replace with t('lyricsflow_bridge_favorite') and add "lyricsflow_bridge_favorite" to main/js/i18n.js
- [ ] **L749** `js-expr:||`: `Unknown Track` -> Replace with t('lyricsflow_bridge_unknown_track') and add "lyricsflow_bridge_unknown_track" to main/js/i18n.js
- [ ] **L750** `js-expr:||`: `Unknown Artist` -> Replace with t('lyricsflow_bridge_unknown_artist') and add "lyricsflow_bridge_unknown_artist" to main/js/i18n.js
- [ ] **L1431** `js-expr:?`: `end="${line.end}ms"` -> Replace with t('lyricsflow_bridge_end_ms') and add "lyricsflow_bridge_end_ms" to main/js/i18n.js
- [ ] **L1432** `js-expr:?`: `ttm:agent="${escapeLyricXml(line.agent)}"` -> Replace with t('lyricsflow_bridge_ttm_agent') and add "lyricsflow_bridge_ttm_agent" to main/js/i18n.js
- [ ] **L1484** `js-expr:?`: `LiriQo · ${provider}` -> Replace with t('lyricsflow_bridge_liriqo') and add "lyricsflow_bridge_liriqo" to main/js/i18n.js
- [ ] **L2374** `js-expr:||`: `Uploaded TTML` -> Replace with t('lyricsflow_bridge_uploaded_ttml') and add "lyricsflow_bridge_uploaded_ttml" to main/js/i18n.js
- [ ] **L2491** `js-expr:?`: `Shuffle: On` -> Replace with t('lyricsflow_bridge_shuffle_on') and add "lyricsflow_bridge_shuffle_on" to main/js/i18n.js
- [ ] **L2503** `js-expr:?`: `Repeat One` -> Replace with t('lyricsflow_bridge_repeat_one') and add "lyricsflow_bridge_repeat_one" to main/js/i18n.js
- [ ] **L2503** `js-expr:?`: `Repeat All` -> Replace with t('lyricsflow_bridge_repeat_all') and add "lyricsflow_bridge_repeat_all" to main/js/i18n.js
- [ ] **L2503** `js-expr::`: `Repeat Off` -> Replace with t('lyricsflow_bridge_repeat_off') and add "lyricsflow_bridge_repeat_off" to main/js/i18n.js
- [ ] **L805** `js-var:label`: `Dolby Atmos` -> Replace with t('lyricsflow_bridge_dolby_atmos') and add "lyricsflow_bridge_dolby_atmos" to main/js/i18n.js
- [ ] **L808** `js-var:label`: `Hi-Res Lossless` -> Replace with t('lyricsflow_bridge_hi_res_lossless') and add "lyricsflow_bridge_hi_res_lossless" to main/js/i18n.js
- [ ] **L811** `js-var:label`: `Lossless` -> Replace with t('lyricsflow_bridge_lossless') and add "lyricsflow_bridge_lossless" to main/js/i18n.js
- [ ] **L814** `js-var:label`: `Apple Digital Master` -> Replace with t('lyricsflow_bridge_apple_digital_master') and add "lyricsflow_bridge_apple_digital_master" to main/js/i18n.js
- [ ] **L816** `js-var:label`: `High Quality AAC` -> Replace with t('lyricsflow_bridge_high_quality_aac') and add "lyricsflow_bridge_high_quality_aac" to main/js/i18n.js
- [ ] **L2063** `js-var:label`: `Custom TTML` -> Replace with t('lyricsflow_bridge_custom_ttml') and add "lyricsflow_bridge_custom_ttml" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/player/playback-controls.js` (4)

- [ ] **L47** `js-dom:.title`: `Loading audio` -> Replace with t('playback_controls_loading_audio') and add "playback_controls_loading_audio" to main/js/i18n.js
- [ ] **L46** `js-attr:aria-label`: `Loading audio` -> Replace with t('playback_controls_loading_audio') and add "playback_controls_loading_audio" to main/js/i18n.js
- [ ] **L86** `js-expr:?`: `Could not skip to the ${action} track.` -> Replace with t('playback_controls_could_not_skip_to_the') and add "playback_controls_could_not_skip_to_the" to main/js/i18n.js
- [ ] **L87** `js-expr::`: `Could not ${action} playback.` -> Replace with t('playback_controls_could_not_playback') and add "playback_controls_could_not_playback" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/player/ui-style.js` (5)

- [ ] **L2** `js-obj-prop:label`: `Auto (Device)` -> Replace with t('ui_style_auto_device') and add "ui_style_auto_device" to main/js/i18n.js
- [ ] **L3** `js-obj-prop:label`: `macOS` -> Replace with t('ui_style_macos') and add "ui_style_macos" to main/js/i18n.js
- [ ] **L4** `js-obj-prop:label`: `tvOS` -> Replace with t('ui_style_tvos') and add "ui_style_tvos" to main/js/i18n.js
- [ ] **L5** `js-obj-prop:label`: `iOS` -> Replace with t('ui_style_ios') and add "ui_style_ios" to main/js/i18n.js
- [ ] **L6** `js-obj-prop:label`: `iPadOS` -> Replace with t('ui_style_ipados') and add "ui_style_ipados" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/player/variable-blur.js` (2)

- [ ] **L166** `js-expr:||`: `Unknown shader compilation error.` -> Replace with t('variable_blur_unknown_shader_compilation_error') and add "variable_blur_unknown_shader_compilation_error" to main/js/i18n.js
- [ ] **L192** `js-expr:||`: `Unknown program link error.` -> Replace with t('variable_blur_unknown_program_link_error') and add "variable_blur_unknown_program_link_error" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/renderer.js` (140)

- [ ] **L47** `js-dom:.title`: `${label} (Always on Top)` -> Replace with t('renderer_always_on_top') and add "renderer_always_on_top" to main/js/i18n.js
- [ ] **L486** `js-dom:.textContent`: `Record timing trace (10 seconds)` -> Replace with t('renderer_record_timing_trace_10_seconds') and add "renderer_record_timing_trace_10_seconds" to main/js/i18n.js
- [ ] **L1778** `js-dom:.textContent`: `iPhone \u2192 ${resolvedHostname || 'Mac'}` -> Replace with t('renderer_iphone_u2192') and add "renderer_iphone_u2192" to main/js/i18n.js
- [ ] **L2384** `js-dom:.textContent`: `Lyrics search is unavailable.` -> Replace with t('renderer_lyrics_search_is_unavailable') and add "renderer_lyrics_search_is_unavailable" to main/js/i18n.js
- [ ] **L2390** `js-dom:.textContent`: `Searching…` -> Replace with t('renderer_searching') and add "renderer_searching" to main/js/i18n.js
- [ ] **L2401** `js-dom:.textContent`: `Track changed. Search again for this song.` -> Replace with t('renderer_track_changed_search_again_for') and add "renderer_track_changed_search_again_for" to main/js/i18n.js
- [ ] **L2420** `js-dom:.textContent`: `Track changed. Search again for this song.` -> Replace with t('renderer_track_changed_search_again_for') and add "renderer_track_changed_search_again_for" to main/js/i18n.js
- [ ] **L2438** `js-dom:.textContent`: `Search failed. Try again.` -> Replace with t('renderer_search_failed_try_again') and add "renderer_search_failed_try_again" to main/js/i18n.js
- [ ] **L3972** `js-dom:.placeholder`: `Search settings…` -> Replace with t('renderer_search_settings') and add "renderer_search_settings" to main/js/i18n.js
- [ ] **L4028** `js-dom:.textContent`: `No matching settings` -> Replace with t('renderer_no_matching_settings') and add "renderer_no_matching_settings" to main/js/i18n.js
- [ ] **L4031** `js-dom:.textContent`: `Try searching for font, glass, blur, offset, or Discord.` -> Replace with t('renderer_try_searching_for_font_glass') and add "renderer_try_searching_for_font_glass" to main/js/i18n.js
- [ ] **L4035** `js-dom:.textContent`: `Clear search` -> Replace with t('renderer_clear_search') and add "renderer_clear_search" to main/js/i18n.js
- [ ] **L4402** `js-dom:.textContent`: `Settings` -> Replace with t('renderer_settings') and add "renderer_settings" to main/js/i18n.js
- [ ] **L4463** `js-dom:.textContent`: `No results for “${searchInput.value.trim()}”` -> Replace with t('renderer_no_results_for') and add "renderer_no_results_for" to main/js/i18n.js
- [ ] **L4681** `js-dom:.textContent`: `Share Lyrics` -> Replace with t('renderer_share_lyrics') and add "renderer_share_lyrics" to main/js/i18n.js
- [ ] **L4695** `js-dom:.textContent`: `Tap lines to select a verse.` -> Replace with t('renderer_tap_lines_to_select_a') and add "renderer_tap_lines_to_select_a" to main/js/i18n.js
- [ ] **L4863** `js-dom:.textContent`: `Copied!` -> Replace with t('renderer_copied') and add "renderer_copied" to main/js/i18n.js
- [ ] **L4876** `js-dom:.textContent`: `Saved!` -> Replace with t('renderer_saved') and add "renderer_saved" to main/js/i18n.js
- [ ] **L2208** `js-attr:aria-label`: `Lyrics from ${name}` -> Replace with t('renderer_lyrics_from') and add "renderer_lyrics_from" to main/js/i18n.js
- [ ] **L2227** `js-attr:aria-label`: `Lyrics` -> Replace with t('renderer_lyrics') and add "renderer_lyrics" to main/js/i18n.js
- [ ] **L3973** `js-attr:aria-label`: `Search settings` -> Replace with t('renderer_search_settings') and add "renderer_search_settings" to main/js/i18n.js
- [ ] **L3982** `js-attr:aria-label`: `Clear search` -> Replace with t('renderer_clear_search') and add "renderer_clear_search" to main/js/i18n.js
- [ ] **L4006** `js-attr:aria-label`: `Settings sections` -> Replace with t('renderer_settings_sections') and add "renderer_settings_sections" to main/js/i18n.js
- [ ] **L4706** `js-attr:aria-label`: `Choose lyrics to share` -> Replace with t('renderer_choose_lyrics_to_share') and add "renderer_choose_lyrics_to_share" to main/js/i18n.js
- [ ] **L6326** `js-attr:aria-label`: `Volume` -> Replace with t('renderer_volume') and add "renderer_volume" to main/js/i18n.js
- [ ] **L130** `js-obj-prop:label`: `Listening` -> Replace with t('renderer_listening') and add "renderer_listening" to main/js/i18n.js
- [ ] **L132** `js-obj-prop:label`: `Watching` -> Replace with t('renderer_watching') and add "renderer_watching" to main/js/i18n.js
- [ ] **L135** `js-obj-prop:label`: `App name` -> Replace with t('renderer_app_name') and add "renderer_app_name" to main/js/i18n.js
- [ ] **L136** `js-obj-prop:label`: `Player app` -> Replace with t('renderer_player_app') and add "renderer_player_app" to main/js/i18n.js
- [ ] **L137** `js-obj-prop:label`: `Artist` -> Replace with t('renderer_artist') and add "renderer_artist" to main/js/i18n.js
- [ ] **L138** `js-obj-prop:label`: `Song name` -> Replace with t('renderer_song_name') and add "renderer_song_name" to main/js/i18n.js
- [ ] **L139** `js-obj-prop:label`: `Custom` -> Replace with t('renderer_custom') and add "renderer_custom" to main/js/i18n.js
- [ ] **L230** `js-obj-prop:title`: `No song playing` -> Replace with t('renderer_no_song_playing') and add "renderer_no_song_playing" to main/js/i18n.js
- [ ] **L1527** `js-obj-prop:label`: `SF Pro` -> Replace with t('renderer_sf_pro') and add "renderer_sf_pro" to main/js/i18n.js
- [ ] **L1529** `js-obj-prop:label`: `Rounded` -> Replace with t('renderer_rounded') and add "renderer_rounded" to main/js/i18n.js
- [ ] **L1530** `js-obj-prop:label`: `Serif` -> Replace with t('renderer_serif') and add "renderer_serif" to main/js/i18n.js
- [ ] **L1531** `js-obj-prop:label`: `Mono` -> Replace with t('renderer_mono') and add "renderer_mono" to main/js/i18n.js
- [ ] **L1537** `js-obj-prop:label`: `Regular` -> Replace with t('renderer_regular') and add "renderer_regular" to main/js/i18n.js
- [ ] **L1538** `js-obj-prop:label`: `Medium` -> Replace with t('renderer_medium') and add "renderer_medium" to main/js/i18n.js
- [ ] **L1539** `js-obj-prop:label`: `Bold` -> Replace with t('renderer_bold') and add "renderer_bold" to main/js/i18n.js
- [ ] **L1540** `js-obj-prop:label`: `Heavy` -> Replace with t('renderer_heavy') and add "renderer_heavy" to main/js/i18n.js
- [ ] **L1631** `js-obj-prop:label`: `MacBook` -> Replace with t('renderer_macbook') and add "renderer_macbook" to main/js/i18n.js
- [ ] **L1638** `js-obj-prop:label`: `AirPods` -> Replace with t('renderer_airpods') and add "renderer_airpods" to main/js/i18n.js
- [ ] **L1690** `js-obj-prop:label`: `AirPlay` -> Replace with t('renderer_airplay') and add "renderer_airplay" to main/js/i18n.js
- [ ] **L1698** `js-obj-prop:label`: `Off` -> Replace with t('renderer_off') and add "renderer_off" to main/js/i18n.js
- [ ] **L1699** `js-obj-prop:label`: `Bluetooth device` -> Replace with t('renderer_bluetooth_device') and add "renderer_bluetooth_device" to main/js/i18n.js
- [ ] **L1700** `js-obj-prop:label`: `iPhone \u2192 device` -> Replace with t('renderer_iphone_u2192_device') and add "renderer_iphone_u2192_device" to main/js/i18n.js
- [ ] **L1701** `js-obj-prop:label`: `Device name` -> Replace with t('renderer_device_name') and add "renderer_device_name" to main/js/i18n.js
- [ ] **L1702** `js-obj-prop:label`: `Custom text` -> Replace with t('renderer_custom_text') and add "renderer_custom_text" to main/js/i18n.js
- [ ] **L1933** `js-obj-prop:label`: `Original` -> Replace with t('renderer_original') and add "renderer_original" to main/js/i18n.js
- [ ] **L1934** `js-obj-prop:label`: `UPPERCASE` -> Replace with t('renderer_uppercase') and add "renderer_uppercase" to main/js/i18n.js
- [ ] **L1935** `js-obj-prop:label`: `lowercase` -> Replace with t('renderer_lowercase') and add "renderer_lowercase" to main/js/i18n.js
- [ ] **L3675** `js-obj-prop:confirmText`: `Clear` -> Replace with t('renderer_clear') and add "renderer_clear" to main/js/i18n.js
- [ ] **L3828** `js-obj-prop:title`: `You're up to date` -> Replace with t('renderer_you_re_up_to_date') and add "renderer_you_re_up_to_date" to main/js/i18n.js
- [ ] **L3829** `js-obj-prop:message`: `yourLyrics ${result.currentVersion} is the latest version.` -> Replace with t('renderer_yourlyrics_is_the_latest_version') and add "renderer_yourlyrics_is_the_latest_version" to main/js/i18n.js
- [ ] **L3830** `js-obj-prop:text`: `OK` -> Replace with t('renderer_ok') and add "renderer_ok" to main/js/i18n.js
- [ ] **L3897** `js-obj-prop:label`: `${value} ms` -> Replace with t('renderer_ms') and add "renderer_ms" to main/js/i18n.js
- [ ] **L3904** `js-obj-prop:label`: `Top right` -> Replace with t('renderer_top_right') and add "renderer_top_right" to main/js/i18n.js
- [ ] **L3905** `js-obj-prop:label`: `Top left` -> Replace with t('renderer_top_left') and add "renderer_top_left" to main/js/i18n.js
- [ ] **L3906** `js-obj-prop:label`: `Bottom right` -> Replace with t('renderer_bottom_right') and add "renderer_bottom_right" to main/js/i18n.js
- [ ] **L3907** `js-obj-prop:label`: `Bottom left` -> Replace with t('renderer_bottom_left') and add "renderer_bottom_left" to main/js/i18n.js
- [ ] **L3934** `js-obj-prop:title`: `Developer Mode ${enabled ? 'Enabled' : 'Disabled'}` -> Replace with t('renderer_developer_mode') and add "renderer_developer_mode" to main/js/i18n.js
- [ ] **L3938** `js-obj-prop:text`: `OK` -> Replace with t('renderer_ok') and add "renderer_ok" to main/js/i18n.js
- [ ] **L3990** `js-obj-prop:label`: `Appearance` -> Replace with t('renderer_appearance') and add "renderer_appearance" to main/js/i18n.js
- [ ] **L3991** `js-obj-prop:label`: `Typography` -> Replace with t('renderer_typography') and add "renderer_typography" to main/js/i18n.js
- [ ] **L3992** `js-obj-prop:label`: `Window` -> Replace with t('renderer_window') and add "renderer_window" to main/js/i18n.js
- [ ] **L3993** `js-obj-prop:label`: `Backdrop` -> Replace with t('renderer_backdrop') and add "renderer_backdrop" to main/js/i18n.js
- [ ] **L3994** `js-obj-prop:label`: `Pronunciation` -> Replace with t('renderer_pronunciation') and add "renderer_pronunciation" to main/js/i18n.js
- [ ] **L3995** `js-obj-prop:label`: `Artwork` -> Replace with t('renderer_artwork') and add "renderer_artwork" to main/js/i18n.js
- [ ] **L3996** `js-obj-prop:label`: `Lyrics` -> Replace with t('renderer_lyrics') and add "renderer_lyrics" to main/js/i18n.js
- [ ] **L3997** `js-obj-prop:label`: `Providers` -> Replace with t('renderer_providers') and add "renderer_providers" to main/js/i18n.js
- [ ] **L3998** `js-obj-prop:label`: `Discord` -> Replace with t('renderer_discord') and add "renderer_discord" to main/js/i18n.js
- [ ] **L3999** `js-obj-prop:label`: `Cache` -> Replace with t('renderer_cache') and add "renderer_cache" to main/js/i18n.js
- [ ] **L4000** `js-obj-prop:label`: `About` -> Replace with t('renderer_about') and add "renderer_about" to main/js/i18n.js
- [ ] **L4121** `js-obj-prop:label`: `TTML (Default)` -> Replace with t('renderer_ttml_default') and add "renderer_ttml_default" to main/js/i18n.js
- [ ] **L4122** `js-obj-prop:label`: `External API` -> Replace with t('renderer_external_api') and add "renderer_external_api" to main/js/i18n.js
- [ ] **L4136** `js-obj-prop:label`: `TTML (Default)` -> Replace with t('renderer_ttml_default') and add "renderer_ttml_default" to main/js/i18n.js
- [ ] **L4137** `js-obj-prop:label`: `External API` -> Replace with t('renderer_external_api') and add "renderer_external_api" to main/js/i18n.js
- [ ] **L4189** `js-obj-prop:label`: `LyricsFlow Community` -> Replace with t('renderer_lyricsflow_community') and add "renderer_lyricsflow_community" to main/js/i18n.js
- [ ] **L4190** `js-obj-prop:label`: `LyricsFlow (Apple Music)` -> Replace with t('renderer_lyricsflow_apple_music') and add "renderer_lyricsflow_apple_music" to main/js/i18n.js
- [ ] **L4191** `js-obj-prop:label`: `Paxsenix` -> Replace with t('renderer_paxsenix') and add "renderer_paxsenix" to main/js/i18n.js
- [ ] **L4192** `js-obj-prop:label`: `Unison` -> Replace with t('renderer_unison') and add "renderer_unison" to main/js/i18n.js
- [ ] **L4193** `js-obj-prop:label`: `Better Lyrics` -> Replace with t('renderer_better_lyrics') and add "renderer_better_lyrics" to main/js/i18n.js
- [ ] **L4194** `js-obj-prop:label`: `Better Lyrics (QQ Music)` -> Replace with t('renderer_better_lyrics_qq_music') and add "renderer_better_lyrics_qq_music" to main/js/i18n.js
- [ ] **L4195** `js-obj-prop:label`: `LiriQo` -> Replace with t('renderer_liriqo') and add "renderer_liriqo" to main/js/i18n.js
- [ ] **L4196** `js-obj-prop:label`: `AMLL TTML DB` -> Replace with t('renderer_amll_ttml_db') and add "renderer_amll_ttml_db" to main/js/i18n.js
- [ ] **L4197** `js-obj-prop:label`: `LRCLIB` -> Replace with t('renderer_lrclib') and add "renderer_lrclib" to main/js/i18n.js
- [ ] **L4527** `js-obj-prop:title`: `Settings` -> Replace with t('renderer_settings') and add "renderer_settings" to main/js/i18n.js
- [ ] **L4529** `js-obj-prop:title`: `Lyrics` -> Replace with t('renderer_lyrics') and add "renderer_lyrics" to main/js/i18n.js
- [ ] **L4560** `js-obj-prop:title`: `Share Lyrics` -> Replace with t('renderer_share_lyrics') and add "renderer_share_lyrics" to main/js/i18n.js
- [ ] **L5622** `js-obj-prop:label`: `Settings` -> Replace with t('renderer_settings') and add "renderer_settings" to main/js/i18n.js
- [ ] **L5623** `js-obj-prop:label`: `Lyrics` -> Replace with t('renderer_lyrics') and add "renderer_lyrics" to main/js/i18n.js
- [ ] **L6362** `js-obj-prop:title`: `Settings` -> Replace with t('renderer_settings') and add "renderer_settings" to main/js/i18n.js
- [ ] **L6364** `js-obj-prop:title`: `Lyrics` -> Replace with t('renderer_lyrics') and add "renderer_lyrics" to main/js/i18n.js
- [ ] **L6365** `js-obj-prop:title`: `Share Lyrics` -> Replace with t('renderer_share_lyrics') and add "renderer_share_lyrics" to main/js/i18n.js
- [ ] **L6484** `js-obj-prop:confirmText`: `Restart` -> Replace with t('renderer_restart') and add "renderer_restart" to main/js/i18n.js
- [ ] **L6485** `js-obj-prop:cancelText`: `Later` -> Replace with t('renderer_later') and add "renderer_later" to main/js/i18n.js
- [ ] **L6494** `js-obj-prop:title`: `Restart Required` -> Replace with t('renderer_restart_required') and add "renderer_restart_required" to main/js/i18n.js
- [ ] **L6597** `js-obj-prop:confirmText`: `Restart` -> Replace with t('renderer_restart') and add "renderer_restart" to main/js/i18n.js
- [ ] **L45** `js-expr:?`: `Unpin window` -> Replace with t('renderer_unpin_window') and add "renderer_unpin_window" to main/js/i18n.js
- [ ] **L45** `js-expr::`: `Pin window` -> Replace with t('renderer_pin_window') and add "renderer_pin_window" to main/js/i18n.js
- [ ] **L60** `js-expr:?`: `Restore` -> Replace with t('renderer_restore') and add "renderer_restore" to main/js/i18n.js
- [ ] **L60** `js-expr::`: `Maximize` -> Replace with t('renderer_maximize') and add "renderer_maximize" to main/js/i18n.js
- [ ] **L176** `js-expr:return`: `Connected` -> Replace with t('renderer_connected') and add "renderer_connected" to main/js/i18n.js
- [ ] **L177** `js-expr:return`: `Connecting…` -> Replace with t('renderer_connecting') and add "renderer_connecting" to main/js/i18n.js
- [ ] **L178** `js-expr:return`: `Discord not running` -> Replace with t('renderer_discord_not_running') and add "renderer_discord_not_running" to main/js/i18n.js
- [ ] **L179** `js-expr:return`: `Add an application ID` -> Replace with t('renderer_add_an_application_id') and add "renderer_add_an_application_id" to main/js/i18n.js
- [ ] **L180** `js-expr:||`: `Unavailable` -> Replace with t('renderer_unavailable') and add "renderer_unavailable" to main/js/i18n.js
- [ ] **L503** `js-expr::`: `Paused` -> Replace with t('renderer_paused') and add "renderer_paused" to main/js/i18n.js
- [ ] **L1107** `js-expr:?`: `${aspect}\u001f${state.source || ''}\u001f${trackKey}` -> Replace with t('renderer_u001f_u001f') and add "renderer_u001f_u001f" to main/js/i18n.js
- [ ] **L1287** `js-expr:?`: `${animatedArtAspect()}\u001f${state.source || ''}\u001f${trackKey}` -> Replace with t('renderer_u001f_u001f') and add "renderer_u001f_u001f" to main/js/i18n.js
- [ ] **L1296** `js-expr:?`: `Hide lyrics` -> Replace with t('renderer_hide_lyrics') and add "renderer_hide_lyrics" to main/js/i18n.js
- [ ] **L1296** `js-expr::`: `Show lyrics` -> Replace with t('renderer_show_lyrics') and add "renderer_show_lyrics" to main/js/i18n.js
- [ ] **L2163** `js-expr:return`: `Unison (Better Lyrics)` -> Replace with t('renderer_unison_better_lyrics') and add "renderer_unison_better_lyrics" to main/js/i18n.js
- [ ] **L2165** `js-expr:||`: `Unavailable` -> Replace with t('renderer_unavailable') and add "renderer_unavailable" to main/js/i18n.js
- [ ] **L2332** `js-expr::`: `lyrics file` -> Replace with t('renderer_lyrics_file') and add "renderer_lyrics_file" to main/js/i18n.js
- [ ] **L2380** `js-expr:?`: `Enter a song or artist.` -> Replace with t('renderer_enter_a_song_or_artist') and add "renderer_enter_a_song_or_artist" to main/js/i18n.js
- [ ] **L2380** `js-expr::`: `No track is playing.` -> Replace with t('renderer_no_track_is_playing') and add "renderer_no_track_is_playing" to main/js/i18n.js
- [ ] **L2406** `js-expr:?`: `${candidates.length} results` -> Replace with t('renderer_results') and add "renderer_results" to main/js/i18n.js
- [ ] **L2407** `js-expr:?`: `Search failed. Try again.` -> Replace with t('renderer_search_failed_try_again') and add "renderer_search_failed_try_again" to main/js/i18n.js
- [ ] **L2407** `js-expr::`: `No lyrics found.` -> Replace with t('renderer_no_lyrics_found') and add "renderer_no_lyrics_found" to main/js/i18n.js
- [ ] **L3401** `js-expr:?`: `sheet-row sheet-row--danger` -> Replace with t('renderer_sheet_row_sheet_row_danger') and add "renderer_sheet_row_sheet_row_danger" to main/js/i18n.js
- [ ] **L3873** `js-expr:?`: `Stop timing recording` -> Replace with t('renderer_stop_timing_recording') and add "renderer_stop_timing_recording" to main/js/i18n.js
- [ ] **L3873** `js-expr::`: `Record timing trace (10 seconds)` -> Replace with t('renderer_record_timing_trace_10_seconds') and add "renderer_record_timing_trace_10_seconds" to main/js/i18n.js
- [ ] **L3936** `js-expr:?`: `Live inspectors, timing recordings and diagnostic reports are now available in Settings.` -> Replace with t('renderer_live_inspectors_timing_recordings_and') and add "renderer_live_inspectors_timing_recordings_and" to main/js/i18n.js
- [ ] **L3945** `js-expr:||`: `LyricsFlow v27.3` -> Replace with t('renderer_lyricsflow_v27_3') and add "renderer_lyricsflow_v27_3" to main/js/i18n.js
- [ ] **L4670** `js-expr:||`: `Your lyrics` -> Replace with t('renderer_your_lyrics') and add "renderer_your_lyrics" to main/js/i18n.js
- [ ] **L4833** `js-expr:?`: `Copying…` -> Replace with t('renderer_copying') and add "renderer_copying" to main/js/i18n.js
- [ ] **L4833** `js-expr::`: `Saving…` -> Replace with t('renderer_saving') and add "renderer_saving" to main/js/i18n.js
- [ ] **L4906** `js-expr:?`: `share-lyrics-btn is-primary` -> Replace with t('renderer_share_lyrics_btn_is_primary') and add "renderer_share_lyrics_btn_is_primary" to main/js/i18n.js
- [ ] **L4919** `js-expr:?`: `<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9...` -> Replace with t('renderer_rect_x_8_y_8') and add "renderer_rect_x_8_y_8" to main/js/i18n.js
- [ ] **L4966** `js-expr:?`: `1 line selected` -> Replace with t('renderer_1_line_selected') and add "renderer_1_line_selected" to main/js/i18n.js
- [ ] **L4966** `js-expr::`: `${count} lines selected` -> Replace with t('renderer_lines_selected') and add "renderer_lines_selected" to main/js/i18n.js
- [ ] **L5574** `js-expr:?`: `Hide Pronunciation` -> Replace with t('renderer_hide_pronunciation') and add "renderer_hide_pronunciation" to main/js/i18n.js
- [ ] **L5574** `js-expr::`: `Show Pronunciation` -> Replace with t('renderer_show_pronunciation') and add "renderer_show_pronunciation" to main/js/i18n.js
- [ ] **L5580** `js-expr:?`: `Hide Translation` -> Replace with t('renderer_hide_translation') and add "renderer_hide_translation" to main/js/i18n.js
- [ ] **L5580** `js-expr::`: `Show Translation` -> Replace with t('renderer_show_translation') and add "renderer_show_translation" to main/js/i18n.js
- [ ] **L6583** `js-expr:?`: `LyricsFlow v27.3` -> Replace with t('renderer_lyricsflow_v27_3') and add "renderer_lyricsflow_v27_3" to main/js/i18n.js
- [ ] **L4770** `js-var:message`: `Up to ${SHARE_MAX_CHARS} characters` -> Replace with t('renderer_up_to_characters') and add "renderer_up_to_characters" to main/js/i18n.js
- [ ] **L6481** `js-var:message`: `Changing Solarium requires restarting yourLyrics to take effect.` -> Replace with t('renderer_changing_solarium_requires_restarting_yourlyrics') and add "renderer_changing_solarium_requires_restarting_yourlyrics" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/solarium/alertview.js` (1)

- [ ] **L313** `js-obj-prop:text`: `Cancel` -> Replace with t('alertview_cancel') and add "alertview_cancel" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/solarium/menuview.js` (1)

- [ ] **L245** `js-expr:??`: `Actions` -> Replace with t('menuview_actions') and add "menuview_actions" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/solarium/sheetview.js` (2)

- [ ] **L55** `js-attr:aria-label`: `Close` -> Replace with t('sheetview_close') and add "sheetview_close" to main/js/i18n.js
- [ ] **L239** `js-expr:?`: `translateY(${(o.pageTop * p).toFixed(2)}px) scale(${(1 - (1 - o.pageScale) * p).toFixed(4)})` -> Replace with t('sheetview_translatey_px_scale') and add "sheetview_translatey_px_scale" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/solarium/tabbar-demo.html` (8)

- [ ] **L6** `html-text:<title>`: `Solarium Liquid Glass Tab Bar — Glasmio Port Demo` -> Add data-i18n="tabbar_demo_solarium_liquid_glass_tab_bar" to <title> and define "tabbar_demo_solarium_liquid_glass_tab_bar" in main/js/i18n.js
- [ ] **L79** `html-text:<h1>`: `Solarium Liquid Glass Tab Bar` -> Add data-i18n="tabbar_demo_solarium_liquid_glass_tab_bar" to <h1> and define "tabbar_demo_solarium_liquid_glass_tab_bar" in main/js/i18n.js
- [ ] **L80** `html-text:<p>`: `Ported from Glasmio — drag across tabs to scrub with spring physics & lens stretch` -> Add data-i18n="tabbar_demo_ported_from_glasmio_drag_across" to <p> and define "tabbar_demo_ported_from_glasmio_drag_across" in main/js/i18n.js
- [ ] **L84** `html-text:<div>`: `Active: Home` -> Add data-i18n="tabbar_demo_active_home" to <div> and define "tabbar_demo_active_home" in main/js/i18n.js
- [ ] **L87** `html-text:<button>`: `Style: Portrait` -> Add data-i18n="tabbar_demo_style_portrait" to <button> and define "tabbar_demo_style_portrait" in main/js/i18n.js
- [ ] **L88** `html-text:<button>`: `Theme: Dark` -> Add data-i18n="tabbar_demo_theme_dark" to <button> and define "tabbar_demo_theme_dark" in main/js/i18n.js
- [ ] **L89** `html-text:<button>`: `Material: Regular` -> Add data-i18n="tabbar_demo_material_regular" to <button> and define "tabbar_demo_material_regular" in main/js/i18n.js
- [ ] **L90** `html-text:<button>`: `Compact: Off` -> Add data-i18n="tabbar_demo_compact_off" to <button> and define "tabbar_demo_compact_off" in main/js/i18n.js

### `vendor/yourlyrics/src/renderer/solarium/tabbar.js` (3)

- [ ] **L578** `js-expr:||`: `Search` -> Replace with t('tabbar_search') and add "tabbar_search" to main/js/i18n.js
- [ ] **L579** `js-expr:||`: `Search` -> Replace with t('tabbar_search') and add "tabbar_search" to main/js/i18n.js
- [ ] **L582** `js-expr:||`: `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-opacity=".95" d="M17.979 18.553c.476 0 .81...` -> Replace with t('tabbar_svg_viewbox_0_0_24') and add "tabbar_svg_viewbox_0_0_24" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/solarium/updateview.js` (8)

- [ ] **L118** `js-dom:.textContent`: `Update Now` -> Replace with t('updateview_update_now') and add "updateview_update_now" to main/js/i18n.js
- [ ] **L126** `js-dom:.textContent`: `Remind Me Later` -> Replace with t('updateview_remind_me_later') and add "updateview_remind_me_later" to main/js/i18n.js
- [ ] **L134** `js-dom:.textContent`: `Learn More` -> Replace with t('updateview_learn_more') and add "updateview_learn_more" to main/js/i18n.js
- [ ] **L72** `js-obj-prop:text`: `This update includes new features, improvements and bug fixes.` -> Replace with t('updateview_this_update_includes_new_features') and add "updateview_this_update_includes_new_features" to main/js/i18n.js
- [ ] **L153** `js-obj-prop:title`: `Software Update` -> Replace with t('updateview_software_update') and add "updateview_software_update" to main/js/i18n.js
- [ ] **L9** `js-expr:?`: `${(mb / 1024).toFixed(2)} GB` -> Replace with t('updateview_gb') and add "updateview_gb" to main/js/i18n.js
- [ ] **L9** `js-expr::`: `${Math.max(1, Math.round(mb))} MB` -> Replace with t('updateview_mb') and add "updateview_mb" to main/js/i18n.js
- [ ] **L106** `js-expr:||`: `Version ${info.version}` -> Replace with t('updateview_version') and add "updateview_version" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/alertview.js` (2)

- [ ] **L79** `js-obj-prop:text`: `OK` -> Replace with t('alertview_ok') and add "alertview_ok" to main/js/i18n.js
- [ ] **L190** `js-obj-prop:text`: `Cancel` -> Replace with t('alertview_cancel') and add "alertview_cancel" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/developer-mode.js` (3)

- [ ] **L77** `js-dom:.textContent`: `Measuring…` -> Replace with t('developer_mode_measuring') and add "developer_mode_measuring" to main/js/i18n.js
- [ ] **L142** `js-expr:?`: `word timing` -> Replace with t('developer_mode_word_timing') and add "developer_mode_word_timing" to main/js/i18n.js
- [ ] **L142** `js-expr::`: `accelerating ${Math.round(line.accelerationProgress * 100)}%` -> Replace with t('developer_mode_accelerating') and add "developer_mode_accelerating" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/hello-screen.js` (4)

- [ ] **L600** `js-dom:.textContent`: `Get Started` -> Replace with t('hello_screen_get_started') and add "hello_screen_get_started" to main/js/i18n.js
- [ ] **L577** `js-attr:aria-label`: `Welcome to yourLyrics` -> Replace with t('hello_screen_welcome_to_yourlyrics') and add "hello_screen_welcome_to_yourlyrics" to main/js/i18n.js
- [ ] **L210** `js-expr:||`: `unknown shader error` -> Replace with t('hello_screen_unknown_shader_error') and add "hello_screen_unknown_shader_error" to main/js/i18n.js
- [ ] **L677** `js-expr:||`: `program link failed` -> Replace with t('hello_screen_program_link_failed') and add "hello_screen_program_link_failed" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/lyrics-sheet.js` (4)

- [ ] **L63** `js-attr:aria-label`: `${role} ${name}. Open profile` -> Replace with t('lyrics_sheet_open_profile') and add "lyrics_sheet_open_profile" to main/js/i18n.js
- [ ] **L42** `js-expr:?`: `Lyrics file` -> Replace with t('lyrics_sheet_lyrics_file') and add "lyrics_sheet_lyrics_file" to main/js/i18n.js
- [ ] **L42** `js-expr::`: `Lyrics from` -> Replace with t('lyrics_sheet_lyrics_from') and add "lyrics_sheet_lyrics_from" to main/js/i18n.js
- [ ] **L43** `js-expr:||`: `No lyrics available` -> Replace with t('lyrics_sheet_no_lyrics_available') and add "lyrics_sheet_no_lyrics_available" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/queue-view.js` (8)

- [ ] **L75** `js-dom:.textContent`: `Queue is empty` -> Replace with t('queue_view_queue_is_empty') and add "queue_view_queue_is_empty" to main/js/i18n.js
- [ ] **L104** `js-dom:.title`: `Remove from queue` -> Replace with t('queue_view_remove_from_queue') and add "queue_view_remove_from_queue" to main/js/i18n.js
- [ ] **L24** `js-template-html`: `AutoPlay` -> Replace with t('queue_view_autoplay') and add "queue_view_autoplay" to main/js/i18n.js
- [ ] **L30** `js-template-html`: `AutoMix` -> Replace with t('queue_view_automix') and add "queue_view_automix" to main/js/i18n.js
- [ ] **L35** `js-template-html`: `Playing Next` -> Replace with t('queue_view_playing_next') and add "queue_view_playing_next" to main/js/i18n.js
- [ ] **L36** `js-template-html`: `Similar songs will play` -> Replace with t('queue_view_similar_songs_will_play') and add "queue_view_similar_songs_will_play" to main/js/i18n.js
- [ ] **L38** `js-template-attr:title`: `Clear Queue` -> Replace with t('queue_view_clear_queue') and add "queue_view_clear_queue" to main/js/i18n.js
- [ ] **L94** `js-expr:||`: `Unknown Track` -> Replace with t('queue_view_unknown_track') and add "queue_view_unknown_track" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/setup-flow.js` (16)

- [ ] **L162** `js-dom:.textContent`: `Opening…` -> Replace with t('setup_flow_opening') and add "setup_flow_opening" to main/js/i18n.js
- [ ] **L164** `js-dom:.textContent`: `Try Again` -> Replace with t('setup_flow_try_again') and add "setup_flow_try_again" to main/js/i18n.js
- [ ] **L66** `js-attr:aria-label`: `Back` -> Replace with t('setup_flow_back') and add "setup_flow_back" to main/js/i18n.js
- [ ] **L71** `js-attr:aria-label`: `Setup progress` -> Replace with t('setup_flow_setup_progress') and add "setup_flow_setup_progress" to main/js/i18n.js
- [ ] **L73** `js-attr:aria-label`: `Step ${index+1}: ${s.title}` -> Replace with t('setup_flow_step') and add "setup_flow_step" to main/js/i18n.js
- [ ] **L19** `js-obj-prop:title`: `Interface Style` -> Replace with t('setup_flow_interface_style') and add "setup_flow_interface_style" to main/js/i18n.js
- [ ] **L19** `js-obj-prop:description`: `Choose how your player is arranged.` -> Replace with t('setup_flow_choose_how_your_player_is') and add "setup_flow_choose_how_your_player_is" to main/js/i18n.js
- [ ] **L20** `js-obj-prop:title`: `Appearance` -> Replace with t('setup_flow_appearance') and add "setup_flow_appearance" to main/js/i18n.js
- [ ] **L20** `js-obj-prop:description`: `Choose a light or dark appearance, or match your system.` -> Replace with t('setup_flow_choose_a_light_or_dark') and add "setup_flow_choose_a_light_or_dark" to main/js/i18n.js
- [ ] **L21** `js-obj-prop:title`: `Liquid Glass` -> Replace with t('setup_flow_liquid_glass') and add "setup_flow_liquid_glass" to main/js/i18n.js
- [ ] **L21** `js-obj-prop:description`: `Use Solarium for glass controls that respond to your artwork.` -> Replace with t('setup_flow_use_solarium_for_glass_controls') and add "setup_flow_use_solarium_for_glass_controls" to main/js/i18n.js
- [ ] **L120** `js-obj-prop:label`: `Automatic` -> Replace with t('setup_flow_automatic') and add "setup_flow_automatic" to main/js/i18n.js
- [ ] **L123** `js-obj-prop:label`: `Liquid Glass` -> Replace with t('setup_flow_liquid_glass') and add "setup_flow_liquid_glass" to main/js/i18n.js
- [ ] **L124** `js-obj-prop:label`: `Standard` -> Replace with t('setup_flow_standard') and add "setup_flow_standard" to main/js/i18n.js
- [ ] **L136** `js-expr:?`: `Start Listening` -> Replace with t('setup_flow_start_listening') and add "setup_flow_start_listening" to main/js/i18n.js
- [ ] **L136** `js-expr::`: `Continue` -> Replace with t('setup_flow_continue') and add "setup_flow_continue" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/sheetview.js` (2)

- [ ] **L65** `js-attr:aria-label`: `Close` -> Replace with t('sheetview_close') and add "sheetview_close" to main/js/i18n.js
- [ ] **L196** `js-expr:?`: `translateY(${o.pageTop * p}px) scale(${1 - (1 - o.pageScale) * p})` -> Replace with t('sheetview_translatey_px_scale') and add "sheetview_translatey_px_scale" to main/js/i18n.js

### `vendor/yourlyrics/src/renderer/ui/updateview.js` (7)

- [ ] **L139** `js-dom:.textContent`: `Learn more…` -> Replace with t('updateview_learn_more') and add "updateview_learn_more" to main/js/i18n.js
- [ ] **L150** `js-dom:.textContent`: `Update Now` -> Replace with t('updateview_update_now') and add "updateview_update_now" to main/js/i18n.js
- [ ] **L158** `js-dom:.textContent`: `Remind Me Later` -> Replace with t('updateview_remind_me_later') and add "updateview_remind_me_later" to main/js/i18n.js
- [ ] **L97** `js-obj-prop:text`: `This update includes new features, improvements and bug fixes.` -> Replace with t('updateview_this_update_includes_new_features') and add "updateview_this_update_includes_new_features" to main/js/i18n.js
- [ ] **L23** `js-expr:?`: `${(mb / 1024).toFixed(2)} GB` -> Replace with t('updateview_gb') and add "updateview_gb" to main/js/i18n.js
- [ ] **L23** `js-expr::`: `${Math.max(1, Math.round(mb))} MB` -> Replace with t('updateview_mb') and add "updateview_mb" to main/js/i18n.js
- [ ] **L131** `js-expr:||`: `Version` -> Replace with t('updateview_version') and add "updateview_version" to main/js/i18n.js
