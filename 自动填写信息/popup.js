/**
 * @Author: wj
 * @FilePath: 自动填写简历信息/popup.js
 * @Description: 弹窗逻辑：读取/保存简历信息到 chrome.storage，并向当前标签页的内容脚本下发填充指令
 */

// 表单字段 id 即存储 key，保持与内容脚本 FIELD_RULES 的 profileKey 一致
const FIELD_IDS = [
  'name', 'gender', 'birthday', 'phone', 'email', 'education',
  'school', 'major', 'graduation', 'workYears', 'city',
  'expectJob', 'expectSalary', 'advantage'
];

const tipEl = document.getElementById('tip');

function showTip(text, isError = false) {
  tipEl.textContent = text;
  tipEl.style.color = isError ? '#d1242f' : '#2da44e';
}

// 打开弹窗时回填已保存的信息，避免用户重复录入
chrome.storage.local.get(FIELD_IDS, (profile) => {
  FIELD_IDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el && profile[id] !== undefined) el.value = profile[id];
  });
});

document.getElementById('saveBtn').addEventListener('click', () => {
  const profile = {};
  FIELD_IDS.forEach((id) => {
    profile[id] = document.getElementById(id).value.trim();
  });
  chrome.storage.local.set(profile, () => showTip('信息已保存'));
});

document.getElementById('fillBtn').addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      showTip('未找到当前标签页', true);
      return;
    }
    // 内容脚本可能因页面在插件安装前已打开而未注入，这里主动注入一次兜底
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['autoWrite.js'] });
    const resp = await chrome.tabs.sendMessage(tab.id, { type: 'FILL_RESUME' });
    if (resp?.filled > 0) {
      showTip(`已填充 ${resp.filled} 个字段，请人工核对后提交`);
    } else {
      showTip('未识别到可填充的表单字段', true);
    }
  } catch (err) {
    console.error('[简历填充] 填充指令下发失败:', err);
    showTip('当前页面不支持填充（如浏览器内置页）', true);
  }
});
