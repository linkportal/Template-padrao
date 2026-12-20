' Roda o watchdog sem janela
CreateObject("Wscript.Shell").Run "node """ & CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName) & "\watchdog.js""", 0, False
