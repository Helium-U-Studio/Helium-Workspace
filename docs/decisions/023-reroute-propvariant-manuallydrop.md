# 023: The process-loopback activation variant is never cleared

## Context
2.7 test 4 moved the capture into a helper process (decision 020) so a native fault could not take Helium down. The helper then crashed on every run, at the same step: `stage: activate`, then exit code `0xC0000374` (heap corruption), one second later. reroute.log from the tester's PC shows five runs, all identical.

`ActivateAudioInterfaceAsync` takes the process-loopback parameters inside a `VT_BLOB` `PROPVARIANT`. Microsoft's own sample builds both on the stack, and the C++ version is correct, because a C++ `PROPVARIANT` is a plain struct. In the `windows` crate 0.62 it is not: `src/extensions/Win32/System/StructuredStorage.rs` gives it a `Drop` that calls `PropVariantClear`, and `PropVariantClear` on a `VT_BLOB` frees `pBlobData` with `CoTaskMemFree`. Ours pointed at a stack local, so the end of `activate()` freed a stack address and Windows ended the process at once.

## Decision
`loopback_variant()` returns `std::mem::ManuallyDrop<PROPVARIANT>`, and `activate` passes `Some(&*var)`. Nothing in the variant is allocated, so nothing needs clearing; the parameters stay the caller's own memory and outlive the activation, which is waited for before the function returns.

## Alternatives considered
- Allocating the parameters with `CoTaskMemAlloc` so the free is legal: it would work, but it leaves the drop free memory the API never owned, and hides the real rule (the variant borrows).
- Building the variant through the crate's safe helpers: they have no constructor for `VT_BLOB`.
- Keeping the crash inside the helper and ignoring it: the feature would never work.

## Consequences
- The helper no longer frees memory it does not own. If a future version of the crate changes the `Drop`, the guard is still correct.
- A Windows-only unit test checks the variant is `VT_BLOB`, that its blob points at the parameters with the right size, that `ManuallyDrop<PROPVARIANT>` needs no drop, and that the parameters are untouched after it goes out of scope.
- Whether the capture itself then works on real hardware is still untested here: no Windows machine with an audio device is available in this workspace.
