// Background service worker — handles all external fetches
// This bypasses the site access toggle requirement on managed/work devices

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'FETCH_CSV') {
    fetch(request.url)
      .then(r => r.text())
      .then(text => sendResponse({ ok: true, data: text }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true; // keep channel open for async response
  }

  if (request.type === 'FETCH_IMAGE') {
    fetch(request.url)
      .then(r => r.blob())
      .then(blob => {
        const reader = new FileReader();
        reader.onload = () => sendResponse({ ok: true, data: reader.result });
        reader.readAsDataURL(blob);
      })
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});
