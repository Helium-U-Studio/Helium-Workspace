; Extra steps for the Windows setup (tauri.conf.json, installerHooks).
;
; helium-mcp.exe is started by the assistant program that uses it, not by Helium, so it can be running
; while an update goes in, and Windows does not let a running program's file be overwritten. It does
; let the file be renamed: the running copy is moved aside and removed the next time it is free.
; A plain copy stays in its place, so the program is not missing if the setup is stopped half-way.
!macro HELIUM_MOVE_ASIDE FILE
  Delete "${FILE}.old"
  Delete "${FILE}.old2"
  ${If} ${FileExists} "${FILE}"
    StrCpy $R9 "${FILE}.old"
    ClearErrors
    Rename "${FILE}" "$R9"
    ${If} ${Errors}
      StrCpy $R9 "${FILE}.old2"
      ClearErrors
      Rename "${FILE}" "$R9"
    ${EndIf}
    ${IfNot} ${FileExists} "${FILE}"
      CopyFiles /SILENT "$R9" "${FILE}"
    ${EndIf}
    ClearErrors
  ${EndIf}
!macroend

!macro HELIUM_TIDY FILE
  Delete "${FILE}.old"
  Delete "${FILE}.old2"
  ClearErrors
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro HELIUM_MOVE_ASIDE "$INSTDIR\mcp\helium-mcp.exe"
  !insertmacro HELIUM_MOVE_ASIDE "$INSTDIR\lsp\luau-lsp.exe"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro HELIUM_TIDY "$INSTDIR\mcp\helium-mcp.exe"
  !insertmacro HELIUM_TIDY "$INSTDIR\lsp\luau-lsp.exe"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro HELIUM_TIDY "$INSTDIR\mcp\helium-mcp.exe"
  !insertmacro HELIUM_TIDY "$INSTDIR\lsp\luau-lsp.exe"
!macroend
