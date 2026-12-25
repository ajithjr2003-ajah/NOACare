// UI-only recovery policy. Never infer that clinical edits are saved or
// clinical results are valid because a route failed to render.
export function workspaceRecoveryState({assessment=false,needsSave=false,saving=false,canRetrySave=false,draftStatus=''}={}) {
 const pending=assessment===true&&needsSave===true;
 const busy=saving===true;
 return {
  status:assessment===true&&typeof draftStatus==='string'?draftStatus:'',
  canRetrySave:pending&&!busy&&canRetrySave===true,
  canReload:!busy,
  reloadLabel:pending?'Reload workspace (unsaved edits may be lost)':'Reload workspace',
  note:pending?'Unsaved changes may be lost if you reload. If available, retry saving the draft and wait for the server confirmation first.':'Reloading restores only information that was successfully saved. Verify the reopened assessment before relying on any result.'
 };
}
