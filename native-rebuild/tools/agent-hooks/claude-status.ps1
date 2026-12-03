# Claude Code command hook. All events are read-only and never affect the agent decision.
$ErrorActionPreference = 'Stop'
try {
    $eventData = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $status = switch ($eventData.hook_event_name) {
        'UserPromptSubmit' { 1 }
        'Notification' { 2 }
        'Stop' { 3 }
        default { return }
    }
    if (-not $eventData.session_id) { return }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes([string]$eventData.session_id)) }
    finally { $sha.Dispose() }
    $sessionTag = 1 + ([BitConverter]::ToUInt32($hash, 0) % 16777215)
    Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class LuludeskAgentStatus {
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string cls,string title);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern uint RegisterWindowMessage(string name);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr hwnd,uint msg,UIntPtr status,IntPtr session);
}
"@
    $window = [LuludeskAgentStatus]::FindWindow('LumeWindowsDynamicIsland','Luludesk')
    if ($window -eq [IntPtr]::Zero) { return }
    $message = [LuludeskAgentStatus]::RegisterWindowMessage('Luludesk.AgentStatus.v1')
    if ($message) { $null = [LuludeskAgentStatus]::PostMessage($window,$message,[UIntPtr]::new([uint32]$status),[IntPtr]::new([int]$sessionTag)) }
} catch { exit 0 }
