Files for the in-app update check (test/e2e.js, "Updates (3.2)"). `new.bin` starts like a Linux program so
the updater takes it for an AppImage; it does nothing. It was signed with a throw-away key, whose private half
was not kept: `good.sig` for version 99.0.0, `older.sig` for 1.0.0, `no-version.sig` without a version, and
`other-key.sig` with a second key. `test-key.pub` is the public half of the first key. None of this is the key
real updates are signed with.
