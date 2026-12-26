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

; Office files (3.7.3): Helium is put in the "Open with" list of Word, PowerPoint and Excel files. It is not
; made their default program: only OpenWithProgids is written, never the extension's own value.
; The endings are those of src-tauri/src/office.rs (test/installer.test.js compares them).
!macro HELIUM_OFFER EXT KIND
  WriteRegNone SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "HeliumWorkspace.${KIND}"
!macroend
!macro HELIUM_OFFER_NOT EXT KIND
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "HeliumWorkspace.${KIND}"
!macroend
!macro HELIUM_KIND KIND NAME
  WriteRegStr SHCTX "Software\Classes\HeliumWorkspace.${KIND}" "" "${NAME}"
  WriteRegStr SHCTX "Software\Classes\HeliumWorkspace.${KIND}\Application" "ApplicationName" "Helium Workspace"
  WriteRegStr SHCTX "Software\Classes\HeliumWorkspace.${KIND}\DefaultIcon" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\",0"
  WriteRegStr SHCTX "Software\Classes\HeliumWorkspace.${KIND}\shell\open\command" "" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\" $\"%1$\""
!macroend
!macro HELIUM_OFFICE_FILES DO
  !insertmacro ${DO} "docx" "Document"
  !insertmacro ${DO} "dotx" "Document"
  !insertmacro ${DO} "docm" "Document"
  !insertmacro ${DO} "pptx" "Presentation"
  !insertmacro ${DO} "potx" "Presentation"
  !insertmacro ${DO} "pptm" "Presentation"
  !insertmacro ${DO} "xlsx" "Spreadsheet"
  !insertmacro ${DO} "xltx" "Spreadsheet"
  !insertmacro ${DO} "xlsm" "Spreadsheet"
  !insertmacro ${DO} "xls" "Spreadsheet"
!macroend
; tells Explorer that the list has changed (SHCNE_ASSOCCHANGED)
!macro HELIUM_TELL_EXPLORER
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro HELIUM_MOVE_ASIDE "$INSTDIR\mcp\helium-mcp.exe"
  !insertmacro HELIUM_MOVE_ASIDE "$INSTDIR\lsp\luau-lsp.exe"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  !insertmacro HELIUM_KIND "Document" "Word document"
  !insertmacro HELIUM_KIND "Presentation" "PowerPoint presentation"
  !insertmacro HELIUM_KIND "Spreadsheet" "Excel spreadsheet"
  !insertmacro HELIUM_OFFICE_FILES HELIUM_OFFER
  !insertmacro HELIUM_TELL_EXPLORER
  !insertmacro HELIUM_TIDY "$INSTDIR\mcp\helium-mcp.exe"
  !insertmacro HELIUM_TIDY "$INSTDIR\lsp\luau-lsp.exe"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro HELIUM_OFFICE_FILES HELIUM_OFFER_NOT
  DeleteRegKey SHCTX "Software\Classes\HeliumWorkspace.Document"
  DeleteRegKey SHCTX "Software\Classes\HeliumWorkspace.Presentation"
  DeleteRegKey SHCTX "Software\Classes\HeliumWorkspace.Spreadsheet"
  !insertmacro HELIUM_TELL_EXPLORER
  !insertmacro HELIUM_TIDY "$INSTDIR\mcp\helium-mcp.exe"
  !insertmacro HELIUM_TIDY "$INSTDIR\lsp\luau-lsp.exe"
!macroend
