const API_URL = 'http://localhost:8000/summarize';

document.addEventListener('DOMContentLoaded', async () => {
  const urlDisplay = document.getElementById('urlDisplay');
  const summarizeBtn = document.getElementById('summarizeBtn');
  const spinner = document.getElementById('spinner');
  const resultArea = document.getElementById('resultArea');
  const resultContent = document.getElementById('resultContent');
  const errorDiv = document.getElementById('error');

  let currentUrl = '';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    currentUrl = tab.url || '';
    urlDisplay.textContent = currentUrl || 'No URL detected';

    if (!isPdfUrl(currentUrl)) {
      urlDisplay.textContent += ' (Not a PDF - click to navigate to a PDF)';
      summarizeBtn.disabled = true;
    }
  } catch (err) {
    urlDisplay.textContent = 'Could not detect current tab';
    console.error(err);
  }

  summarizeBtn.addEventListener('click', async () => {
    if (!currentUrl || !isPdfUrl(currentUrl)) {
      showError('Please navigate to a PDF file first');
      return;
    }

    summarizeBtn.disabled = true;
    spinner.classList.add('visible');
    resultArea.classList.remove('visible');
    errorDiv.classList.remove('visible');

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          pdf_url: currentUrl,
          user_query: 'Provide a comprehensive summary of this paper'
        }),
      });

      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      const data = await response.json();
      resultContent.textContent = data.summary;
      resultArea.classList.add('visible');
    } catch (err) {
      showError(`Failed to summarize: ${err.message}. Is the backend running?`);
    } finally {
      summarizeBtn.disabled = false;
      spinner.classList.remove('visible');
    }
  });

  function isPdfUrl(url) {
    return url.toLowerCase().endsWith('.pdf') ||
           url.toLowerCase().includes('.pdf?') ||
           url.toLowerCase().includes('arxiv.org/pdf') ||
           url.toLowerCase().includes('researchgate.net/publication');
  }

  function showError(message) {
    errorDiv.textContent = message;
    errorDiv.classList.add('visible');
  }
});