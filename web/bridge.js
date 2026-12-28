// Connects the page to the Rust side of the app (Tauri). Gives app.js the same
// window.calendarAPI it had under Electron, plus a CozyMusic player that is driven by Rust.
(() => {
  'use strict';
  // a part of a split view (74-split.js) is a page inside the page, and uses the outer one's connection
  const PANE = window !== window.parent;
  let T = window.__TAURI__;
  if (PANE) { try { T = window.parent.__TAURI__ || T; } catch { /* not ours */ } }
  if (!T) return; // opened in a plain browser: app.js falls back to local storage
  const inv = T.core.invoke;
  let codeProject = null; // see codeUse below
  const heard = new Set(); // what this page listens to; a part of a split view stops them all when it closes
  let gone = false; // closed while a listener was still being set up: it is stopped as soon as it is there
  const listen = (name, cb) => T.event.listen(name, cb).then((un) => {
    if (gone) { un(); return () => {}; }
    heard.add(un);
    return () => { heard.delete(un); un(); };
  });
  const ua = navigator.userAgent;
  const platform = /Macintosh|Mac OS X/.test(ua) ? 'darwin' : /Windows/.test(ua) ? 'win32' : 'linux';

  const once = {};
  const listenOnly = (name, cb) => {
    if (once[name]) once[name]();
    listen(name, (e) => cb(e.payload)).then((un) => (once[name] = un));
  };

  window.calendarAPI = {
    platform,
    letGo: () => { gone = true; for (const un of heard) un(); heard.clear(); },
    load: () => inv('load_data'),
    dataStatus: () => inv('data_status'),
    // 3.2 updates (updates.rs)
    updateAbout: () => inv('update_about'),
    updateCheck: () => inv('update_check'),
    updateDownload: () => inv('update_download'),
    updateCancel: () => inv('update_cancel'),
    updateInstall: () => inv('update_install'),
    updateFinished: () => inv('update_finished'),
    onUpdateProgress: (cb) => listenOnly('update-progress', cb),
    save: (data) => inv('save_data', { data }),
    openDataFolder: () => inv('open_data_folder'),
    notify: ({ title, body }) => inv('notify', { title, body }),
    // 2.9 Stream privacy (privacy.rs)
    privacyGet: () => inv('privacy_get'),
    privacySet: (s) => inv('privacy_set', { s }),
    onPrivacyOn: (cb) => listenOnly('privacy-on', cb),
    onGotoDate: () => {},
    copyText: (text) => inv('copy_text', { text }),
    copyImage: (dataUrl) => inv('copy_image', { png: String(dataUrl).split(',')[1] }),
    saveFile: ({ name, text, dataUrl }) => inv('save_file', { name, text: text ?? null, dataUrl: dataUrl ?? null }),
    importIcs: () => inv('import_ics'),
    importShare: () => inv('import_share'),
    codeToVscode: (name, ext, text) => inv('code_to_vscode', { name, ext, text }),
    codeFromVscode: (path) => inv('code_from_vscode', { path }),
    adsTokenStatus: () => inv('ads_token_status'),
    adsTokenSet: (token) => inv('ads_token_set', { token }),
    adsTokenForget: () => inv('ads_token_forget'),
    shareSeal: (text, password) => inv('share_seal', { text, password }),
    sharePack: (files) => inv('share_pack', { files }),
    shareUnpack: (name, data) => inv('share_unpack', { name, data }),
    shareOpen: (text, password) => inv('share_open', { text, password }),
    applySettings: (p) => inv('apply_settings', { p }),
    getLogin: () => inv('get_login'),
    setLogin: (on) => inv('set_login', { on }),
    onOpenSettings: (cb) => listenOnly('open-settings', cb),
    onMusicToggle: () => {}, // the tray talks to the Rust player directly
    musicList: () => inv('music_list'),
    musicAdd: () => inv('music_add'),
    musicRead: (id) => inv('music_read', { id }),
    musicRemove: (id) => inv('music_remove', { id }),
    ready: () => inv('app_ready'),
    alarmRing: (title, body) => inv('alarm_ring', { title, body }),
    alarmStop: () => inv('alarm_stop'),
    libraryImport: () => inv('library_import'),
    librarySave: async (file) => inv('library_save', new Uint8Array(await file.arrayBuffer()), { headers: { 'x-name': encodeURIComponent(file.name) } }),
    // 3.0.1 test 4: a big dropped file, in parts, so neither side holds all of it at once
    libraryUploadBegin: (name) => inv('library_upload_begin', { name }),
    libraryUploadPart: (token, bytes) => inv('library_upload_part', bytes, { headers: { 'x-token': token } }),
    libraryUploadEnd: (token) => inv('library_upload_end', { token }),
    libraryUploadAbort: (token) => inv('library_upload_abort', { token }),
    libraryReveal: (file) => inv('library_reveal', { file }),
    onLibraryDropped: (cb) => listenOnly('library-dropped', cb),
    libraryStarter: () => inv('library_starter'),
    libraryRemove: (file) => inv('library_remove', { file }),
    libraryText: (file) => inv('library_text', { file }),
    libraryEpub: (file) => inv('library_epub', { file }),
    librarySearch: (query) => inv('library_search', { query }),
    libraryOpen: (file) => inv('library_open', { file }),
    // Office (3.7.3): a file comes as its hash (64 letters) and then its bytes, and goes back with the hash it came from
    officeRead: async (file, original) => { const b = new Uint8Array(await inv('office_read', { file, original: !!original })); return { print: String.fromCharCode(...b.subarray(0, 64)), bytes: b.slice(64) }; },
    officeWrite: (file, base, keep, bytes) => inv('office_write', new Uint8Array(bytes), { headers: { 'x-file': encodeURIComponent(file), 'x-base': base, 'x-keep': keep ? '1' : '0' } }),
    officeLook: (file) => inv('office_look', { file }),
    officeFontsMissing: (names) => inv('office_fonts_missing', { names }),
    officeArrivals: () => inv('office_arrivals'),
    onOfficeArrived: (cb) => listenOnly('office-arrived', cb),
    officeScreens: () => inv('office_screens'),
    officeShow: (at) => inv('office_show', { at }),
    officeShowEnd: () => inv('office_show_end'),
    onOfficeShowClosed: (cb) => listenOnly('office-show-closed', cb),
    officeFont: async (family, bold, italic) => new Uint8Array(await inv('office_font', { family, bold, italic })),
    // search across everything, and backups
    search: (query, limit) => inv('search_query', { query, limit }),
    backupList: () => inv('backup_list'),
    backupNow: () => inv('backup_now'),
    backupRestore: (name) => inv('backup_restore', { name }),
    backupImport: () => inv('backup_import'),
    exportEverything: (name) => inv('export_everything', { name }),
    // the online library (needs internet) and the terminal launcher
    onlineSearch: (source, query, newest) => inv('online_search', { source, query, newest: !!newest }),
    onlineBooks: (ask) => inv('online_books', { ask }),
    // { id, url, others, ext, title }; progress comes as onDownloadProgress({ id, got, total })
    onlineDownload: (ask) => inv('online_download', { ask }),
    onlineDownloadStop: (id) => inv('online_download_stop', { id }),
    onDownloadProgress: (cb) => listenOnly('download-progress', cb),
    openTaskManager: () => inv('open_task_manager'),
    openTerminal: (admin) => inv('open_terminal', { admin: !!admin }),
    openSnippingTool: (video) => inv('open_snipping_tool', { video: !!video }),
    youtubeTitles: (ids) => inv('youtube_titles', { ids }),
    newsFeed: (url) => inv('news_feed', { url }),
    launcherScan: () => inv('launcher_scan'),
    launcherPick: () => inv('launcher_pick'),
    launcherIcons: (paths) => inv('launcher_icons', { paths }),
    launcherOpen: (path) => inv('launcher_open', { path }),
    // project folders and developer links (2.8b): by project id and a path inside it, never a full path
    projectsList: () => inv('projects_list'),
    projectsAdd: () => inv('projects_add'),
    projectsRemove: (id) => inv('projects_remove', { id }),
    projectsRename: (id, name) => inv('projects_rename', { id, name }),
    devlinksInstalled: () => inv('devlinks_installed'),
    projectOpenVscode: (id, path, line) => inv('project_open_vscode', { id, path: path || null, line: line || null }),
    projectOpenGithubDesktop: (id) => inv('project_open_github_desktop', { id }),
    githubDesktopClone: (url) => inv('github_desktop_clone', { url }),
    projectGitStatus: (id) => inv('project_git_status', { id }),
    projectTodos: (id) => inv('project_todos', { id }),
    importTrello: () => inv('import_trello'),
    libraryPdfProtect: (file, title, password) => inv('library_pdf_protect', { file, title, password }),
    importMarkdownFolder: () => inv('import_markdown_folder'),
    ghActionsStatus: (repo, workflow, branch) => inv('gh_actions_status', { repo, workflow, branch: branch || null }),
    ghActionsTokenSave: (token) => inv('gh_actions_token_save', { token }),
    ghActionsTokenForget: () => inv('gh_actions_token_forget'),
    ghActionsTokenSaved: () => inv('gh_actions_token_saved'),
    onlineFreeCopy: (doi, email) => inv('online_free_copy', { doi, email }),
    quickCaptureSet: (on) => inv('quick_capture_set', { on }),
    quickCaptureDone: (restore) => inv('quick_capture_done', { restore }),
    onQuickCapture: (cb) => listenOnly('quick-capture', cb),
    // 2.9: Library files, pictures, videos and music come through Helium's own heliumfile: scheme,
    // which opens them sealed or plain, in ranges, for this window only (lockfiles.rs)
    libraryUrl: (file) => (file ? `${fileBase}/library/${encodeURIComponent(file)}` : ''),
    weatherSearch: (name) => inv('weather_search', { name }),
    weatherForecast: (lat, lon) => inv('weather_forecast', { lat, lon }),
    openExternal: (url) => inv('open_external', { url }),
    toggleFullscreen: () => inv('toggle_fullscreen'),
    setFullscreen: (on) => inv('set_fullscreen', { on: !!on }),
    isFullscreen: () => inv('is_fullscreen'),
    youtubePlaylist: (list) => inv('youtube_playlist', { list }),
    youtubePlaylistProgress: () => inv('youtube_playlist_progress'),
    // the separate YouTube player process (kept out of window shares)
    playerStart: () => inv('player_start'),
    live2dStatus: () => inv('live2d_status'),
    live2dAddCore: () => inv('live2d_add_core'),
    live2dRemoveCore: () => inv('live2d_remove_core'),
    live2dImportModel: () => inv('live2d_import_model'),
    // 2.8c item 24: the Code tab works in Helium's own folder (null) or a project's (its id)
    codeUse: (id) => { codeProject = id || null; },
    codeList: () => inv('code_list', { project: codeProject }),
    codeRead: (path) => inv('code_read', { project: codeProject, path }),
    codeWrite: (path, text) => inv('code_write', { project: codeProject, path, text }),
    codeCreate: (path, dir) => inv('code_create', { project: codeProject, path, dir }),
    codeRename: (from, to) => inv('code_rename', { project: codeProject, from, to }),
    codeDelete: (path) => inv('code_delete', { project: codeProject, path }),
    codeUndelete: (kept, path) => inv('code_undelete', { project: codeProject, kept, path }),
    codeOpenVscode: (path) => inv('code_open_vscode', { project: codeProject, path }),
    rerouteStart: (mute) => inv('reroute_start', { mute }),
    rerouteStop: () => inv('reroute_stop'),
    rerouteStatus: () => inv('reroute_status'),
    playerSend: (msg) => inv('player_send', { msg }),
    playerStatus: () => inv('player_status'),
    onPlayerMsg: (cb) => listenOnly('player-msg', cb),
    // where music, stations and alarms play
    musicOutputs: () => inv('music_outputs'),
    musicOutput: (name) => inv('music_output', { name }),
    // Gmail alerts (the app password goes to the system's credential store, never back here)
    mailSetup: (email, password) => inv('mail_setup', { email, password }),
    mailCheck: () => inv('mail_check'),
    mailForget: () => inv('mail_forget'),
    // Sequence ID (needs internet): NCBI BLAST and taxonomy
    seqBlastPut: (seq, database, email) => inv('seq_blast_put', { seq, database, email }),
    seqBlastCheck: (email) => inv('seq_blast_check', { email }),
    seqBlastStatus: (rid) => inv('seq_blast_status', { rid }),
    seqBlastResult: (rid) => inv('seq_blast_result', { rid }),
    seqAlignments: (rid, hit) => inv('seq_alignments', { rid, hit }),
    seqTaxonomy: (ids, email) => inv('seq_taxonomy', { ids, email }),
    // "View in Library": the app's own reader window
    webappOpen: (id, name, url) => inv('webapp_open', { id, name, url }),
    // Watch (2.8): tabs inside the main window (watch.rs); absent from builds without the feature
    watchOpen: (id, url, bounds) => inv('watch_open', { id, url, bounds }),
    watchBounds: (label, bounds) => inv('watch_bounds', { label, bounds }),
    watchShown: (label, shown) => inv('watch_shown', { label, shown }),
    watchHideAll: () => inv('watch_hide_all'),
    watchGo: (label, url) => inv('watch_go', { label, url }),
    watchDownloadAllow: (label, url, name) => inv('watch_download_allow', { label, url, name }),
    codeBytecode: (lang, form, level, text) => inv('code_bytecode', { lang, form, level, text }),
    downloadShow: (name) => inv('download_show', { name }),
    watchStep: (label, what) => inv('watch_step', { label, what }),
    onWatchPage: (cb) => listenOnly('watch-page', cb),
    onWatchPopup: (cb) => listenOnly('watch-popup', cb),
    watchPause: (label) => inv('watch_pause', { label }),
    watchClose: (label) => inv('watch_close', { label }),
    // 2.9: sleep, pause (Windows), mute, and whether the keeper webview is there
    watchUnload: (label) => inv('watch_unload', { label }),
    watchSuspend: (label) => inv('watch_suspend', { label }),
    watchMute: (label, on) => inv('watch_mute', { label, on }),
    watchKeeper: () => inv('watch_keeper'),
    onWatchSuspended: (cb) => listenOnly('watch-suspended', cb),
    watchTabs: () => inv('watch_tabs'),
    watchClearData: () => inv('watch_clear_data'),
    watchProfileSize: () => inv('watch_profile_size'),
    watchOpenInOperaGx: (label) => inv('watch_open_in_opera_gx', { label }),
    watchTestBase: () => inv('watch_test_base'),
    onWatchKey: (cb) => listenOnly('watch-key', cb),
    onWatchFullscreen: (cb) => listenOnly('watch-fullscreen', cb),
    onWatchDownload: (cb) => listenOnly('watch-download', cb),
    lockStatus: () => inv('lock_status'),
    lockSetup: (password, data) => inv('lock_setup', { password, data }),
    lockUnlock: (password) => inv('lock_unlock', { password }),
    lockRecover: (recovery, password) => inv('lock_recover', { recovery, password }),
    lockChange: (old, password) => inv('lock_change', { old, password }),
    lockCheck: (password) => inv('lock_check', { password }),
    lockNow: () => inv('lock_now'),
    // 2.9: Windows Hello for the workspace lock (hello.rs)
    lockHelloStatus: () => inv('lock_hello_status'),
    lockHelloOn: (password) => inv('lock_hello_on', { password }),
    lockHelloUnlock: () => inv('lock_hello_unlock'),
    lockHelloOff: () => inv('lock_hello_off'),
    onLockFiles: (cb) => listenOnly('lock-files', cb),
    // 2.9 item 25: language servers for Library › Code (Rust picks and starts the program)
    lspStatus: (lang) => inv('lsp_status', { lang }),
    lspStart: (lang) => inv('lsp_start', { lang, project: codeProject }),
    lspSend: (id, msg) => inv('lsp_send', { id, msg }),
    lspStop: (id) => inv('lsp_stop', { id }),
    lspReset: () => inv('lsp_reset'),
    // 3.6: R (rbox.rs, rproc.rs). Scripts are files of Helium's own code folder, whatever project Code shows
    rScripts: () => inv('code_list', { project: null }),
    rScriptRead: (path) => inv('code_read', { project: null, path }),
    rScriptWrite: (path, text) => inv('code_write', { project: null, path, text }),
    rScriptNew: (path, dir) => inv('code_create', { project: null, path, dir }),
    rScriptRename: (from, to) => inv('code_rename', { project: null, from, to }),
    rScriptDelete: (path) => inv('code_delete', { project: null, path }),
    rScriptBack: (kept, path) => inv('code_undelete', { project: null, kept, path }),
    rBoxStop: (n, end) => inv('r_box_stop', { n, end }),
    rOnline: (on) => inv('r_online', { on }),
    rPackages: (forget, clear) => inv('r_packages', { forget: !!forget, clear: !!clear }),
    rFiles: () => inv('r_files'),
    narratorLine: async (voice, id) => new Blob([await inv('narrator_line', { voice, id })], { type: 'audio/wav' }),
    narratorCall: () => inv('narrator_call'),
    aloudVoices: () => inv('aloud_voices'),
    aloudSay: async (text, voice, rate) => new Blob([await inv('aloud_say', { text, voice, rate })], { type: 'audio/wav' }),
    rFileRead: async (name) => new Uint8Array(await inv('r_file_read', { name })),
    rFileWrite: (name, bytes) => inv('r_file_write', bytes, { headers: { 'x-name': encodeURIComponent(name) } }),
    rFileDelete: (name) => inv('r_file_delete', { name }),
    rStatus: () => inv('r_status'),
    rPick: (what) => inv('r_pick', { what }),
    rStart: (keep) => inv('r_start', { keep: !!keep }),
    rForbid: () => inv('r_forbid'),
    rSend: (id, line) => inv('r_send', { id, line }),
    rSheet: (id, name, csv) => inv('r_sheet', { id, name, csv }),
    rStop: (id) => inv('r_stop', { id: id ?? null }),
    onR: (cb) => listenOnly('r-out', cb),
    onLsp: (cb) => listenOnly('lsp-msg', cb),
    // 2.9.0-alpha.5: a line for hang.log when the page itself paused
    pageStall: (note) => inv('page_stall', { note }),
    // 3.0 Assistants: the local door for helium-mcp, and answers to its calls
    mcpSet: (on) => inv('mcp_set', { on }),
    mcpAnswer: (call, ok, result, error) => inv('mcp_answer', { call, ok, result, error }),
    onMcpCall: (cb) => listenOnly('mcp-call', cb),
    mcpStatus: () => inv('mcp_status'),
    onMcpConn: (cb) => listenOnly('mcp-conn', cb),
    lockDisable: (password, data) => inv('lock_disable', { password, data }),
    lockRestart: () => inv('lock_restart'),
    lockReminders: (list) => inv('lock_reminders', { list }),
    // the screen of an iPhone (3.8): `take` is given each message as a Uint8Array
    phoneStatus: () => inv('phone_status'),
    phoneChoose: () => inv('phone_choose'),
    phoneStart: (take) => { const to = new window.__TAURI__.core.Channel(); to.onmessage = (m) => take(new Uint8Array(m)); return inv('phone_start', { to }); },
    phoneStop: () => inv('phone_stop'),
    // locks for one thing at a time (3.8): keys stay in Rust
    boxMake: (id, password) => inv('box_make', { id, password }),
    boxOpen: (id, head, enc, secret) => inv('box_open', { id, head, enc, secret }),
    boxSeal: (id, text) => inv('box_seal', { id, text }),
    boxRekey: (id, password) => inv('box_rekey', { id, password }),
    boxClose: (id) => inv('box_close', { id: id || null }),
    boxSealFiles: (id, files, newNames) => inv('box_seal_files', { id, files, newNames }),
    boxFreeFiles: (id, files) => inv('box_free_files', { id, files }),
    boxDropFiles: (id) => inv('box_drop_files', { id }),
    boxForgetSearch: () => inv('box_forget_search'),
    boxCopies: () => inv('box_copies'),
    boxCopyRead: (name) => inv('box_copy_read', { name }),
    boxCopyWrite: (name, data) => inv('box_copy_write', { name, data }),
    lockSealText: (text) => inv('lock_seal_text', { text }),
    lockOpenText: (sealed) => inv('lock_open_text', { sealed }),
    librarySetText: (file, text) => inv('library_set_text', { file, text }),
    // the vault (Library › Vault): keys stay in Rust; vaultRead gives the bytes of one file
    systemStatus: () => inv('system_status'),
    systemApps: () => inv('system_apps'),
    systemSet: (what, value) => inv('system_set', { what, value }),
    vaultStatus: () => inv('vault_status'),
    vaultCreate: (password) => inv('vault_create', { password }),
    vaultUnlock: (password) => inv('vault_unlock', { password }),
    vaultRecover: (code, password) => inv('vault_recover', { code, password }),
    vaultLock: () => inv('vault_lock'),
    vaultChangePassword: (old, password) => inv('vault_change_password', { old, password }),
    vaultSetIdle: (minutes) => inv('vault_set_idle', { minutes }),
    vaultAdd: () => inv('vault_add'),
    vaultAddLibrary: (file, name) => inv('vault_add_library', { file, name }),
    vaultRead: (id) => inv('vault_read', { id }),
    vaultExport: (id, name) => inv('vault_export', { id, name }),
    vaultOpen: (id) => inv('vault_open', { id }),
    vaultRename: (id, name) => inv('vault_rename', { id, name }),
    vaultDelete: (id) => inv('vault_delete', { id }),
    vaultPick: (kind) => inv('vault_pick', { kind }),
    vaultLockFile: (i, password) => inv('vault_lock_file', { i, password }),
    vaultUnlockFile: (i, password) => inv('vault_unlock_file', { i, password }),
    vaultShowFolder: (i) => inv('vault_show_folder', { i }),
    vaultDeleteOriginals: (which) => inv('vault_delete_originals', { which }),
    vaultNew: (name, text) => inv('vault_new', { name, text }),
    vaultSave: (id, text) => inv('vault_save', { id, text }),
    vaultChoosePlace: () => inv('vault_choose_place'),
    vaultMove: () => inv('vault_move'),
    vaultHideNames: (hide) => inv('vault_hide_names', { hide }),
    vaultDeleteKept: () => inv('vault_delete_kept'),
    vaultShow: (id) => inv('vault_show', { id: id || null }),
    vaultArrivals: () => inv('vault_arrivals'),
    vaultVisit: () => inv('vault_visit'),
    onVaultArrived: (cb) => listenOnly('vault-arrived', cb),
    onVaultLocked: (cb) => listenOnly('vault-locked', cb),
    // offline speech-to-text: 16 kHz mono samples in, words out
    sttStatus: () => inv('stt_status'),
    sttTranscribe: (samples) => inv('stt_transcribe', new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength)),
    sttCancel: () => inv('stt_cancel'),
    sttDownload: () => inv('stt_download'),
    sttImport: () => inv('stt_import'),
    sttRemove: () => inv('stt_remove'),
    onSttProgress: (cb) => listenOnly('stt-progress', cb),
    onReaderSaved: (cb) => listenOnly('reader-saved', cb),
    // pictures and videos on the notes space
    mediaAdd: () => inv('media_add'),
    mediaAddPaths: (paths) => inv('media_add_paths', { paths }),
    mediaFromClipboard: () => inv('media_from_clipboard'),
    mediaPrune: (keep) => inv('media_prune', { keep }),
    // pictures of project pages (docmedia.rs): a blob in, the file's name out
    docMediaSave: async (blob) => inv('doc_media_save', new Uint8Array(await blob.arrayBuffer())),
    docMediaTidy: (keep) => inv('doc_media_tidy', { keep }),
    docMediaUrl: (file) => (file ? `${fileBase}/doc-media/${encodeURIComponent(file)}` : ''),
    clipboardPeek: () => inv('clipboard_peek'),
    mediaUrl: (file) => (file ? `${fileBase}/media/${encodeURIComponent(file)}` : ''),
    // a File dropped onto the notes space: its bytes go straight to Rust
    mediaSave: async (file) => inv('media_save', new Uint8Array(await file.arrayBuffer()), { headers: { 'x-name': encodeURIComponent(file.name) } }),
  };
  const fileBase = platform === 'win32' ? 'http://heliumfile.localhost' : 'heliumfile://localhost';
  window.calendarAPI.mediaReady = Promise.resolve(); // file addresses no longer wait for the folder's path

  // ---------- the music player lives in Rust; this mirrors its state for the page ----------
  const STATIONS = [
    { id: 'lofi', name: 'Lo-fi beats', blurb: 'Warm keys, soft drums, vinyl crackle' },
    { id: 'lofi-night', name: 'Late-night lo-fi', blurb: 'Slower, minor-key and dreamy' },
    { id: 'lofi-rain', name: 'Lo-fi & rain', blurb: 'The beats, with rain on the window' },
    { id: 'lofi-cafe', name: 'Jazz café lo-fi', blurb: 'Walking bass, brushed drums, a quiet café around you' },
    { id: 'lofi-coast', name: 'Seaside lo-fi', blurb: 'Fingerpicked guitar, a slow beat, waves coming in' },
    { id: 'lofi-hiphop', name: 'Lo-fi hip hop', blurb: 'Dusty boom-bap drums, chopped keys, a deep bass' },
    { id: 'rain', name: 'Rain on the window', blurb: 'Drops tapping on the glass' },
    { id: 'storm', name: 'Heavy rain & thunder', blurb: 'A downpour with distant thunder' },
    { id: 'forest', name: 'Forest', blurb: 'Birdsong, rustling leaves, a little stream' },
    { id: 'night-forest', name: 'Night forest', blurb: 'Owls calling to each other, crickets, wind in the trees' },
    { id: 'wind', name: 'Wind', blurb: 'A soft wind with slow gusts' },
    { id: 'fire', name: 'Fireplace', blurb: 'A crackling fire' },
  ];
  let current = { playing: false, kind: 'station', id: 'lofi', name: 'Lo-fi beats' };
  let last = 'lofi';
  let onError = () => {};
  const listeners = new Set();
  listen('music-state', (e) => {
    current = e.payload;
    if (current.kind === 'station' && current.id) last = current.id;
    listeners.forEach((fn) => fn(current));
  });
  listen('music-error', (e) => onError(e.payload));
  inv('music_state').then((s) => { if (s) { current = s; listeners.forEach((fn) => fn(current)); } });

  window.CozyMusic = {
    STATIONS,
    play: (id) => { last = id; return inv('music_play', { id }); },
    playTracks: (list, i) => inv('music_play_tracks', { ids: list.map((t) => t.id), index: i }),
    updateTracks: (list) => inv('music_set_tracks', { ids: list.map((t) => t.id) }),
    stop: () => inv('music_stop'),
    toggle: () => inv('music_toggle', { fallback: last }),
    next: () => inv('music_next'),
    prev: () => inv('music_prev'),
    setVolume: (v) => inv('music_volume', { v: Math.max(0, Math.min(1, Number(v) || 0)) }),
    setLast: (id) => { if (STATIONS.some((s) => s.id === id)) last = id; },
    state: () => current,
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    onError: (fn) => { onError = fn; },
    _debug: () => inv('music_debug'),
  };

  // ---------- window frame: our own buttons on Windows and Linux; macOS keeps its traffic lights ----------
  if (!PANE) document.addEventListener('DOMContentLoaded', () => {
    // empty parts of the title bar move the window (buttons and fields inside stay clickable)
    document.querySelectorAll('.titlebar, .titlebar .brand, .titlebar .nav, .titlebar h1')
      .forEach((el) => el.setAttribute('data-tauri-drag-region', ''));
    if (platform === 'darwin') return;
    const box = document.getElementById('win-controls');
    if (!box) return;
    const w = T.window.getCurrentWindow();
    document.body.classList.add('custom-frame');
    box.hidden = false;
    document.getElementById('win-min').onclick = () => w.minimize();
    document.getElementById('win-max').onclick = () => w.toggleMaximize();
    document.getElementById('win-close').onclick = () => w.close();
  });
})();
