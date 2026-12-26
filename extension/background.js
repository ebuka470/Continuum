const MENU_ID = "send-to-continuum";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({id:MENU_ID, title:"Send to Continuum", contexts:["selection"]});
});

// The panel is opened from onClicked so that the click also grants activeTab.
chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:false});
chrome.action.onClicked.addListener(tab => chrome.sidePanel.open({windowId:tab.windowId}));

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID || !tab?.id) return;
  // Must run before any await, while Chrome still counts this as a user action.
  const opened = chrome.sidePanel.open({windowId:tab.windowId});
  let text = "";
  try {
    // Reading the selection directly keeps line breaks, which selectionText loses.
    const [result] = await chrome.scripting.executeScript({
      target:{tabId:tab.id, frameIds:[info.frameId || 0]},
      func:() => window.getSelection()?.toString() || ""
    });
    text = result?.result || "";
  } catch { /* PDFs and some frames cannot be scripted. */ }
  text ||= info.selectionText || "";
  if (text) await chrome.storage.session.set({incoming:{text:text.slice(0,100000), url:info.pageUrl || "", at:Date.now()}});
  await opened;
});
