' Roda o start-server.bat sem janela (tarefa agendada no logon)
CreateObject("Wscript.Shell").Run """" & CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName) & "\start-server.bat""", 0, False
