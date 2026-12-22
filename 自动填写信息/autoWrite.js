/**
 * @Author: wj
 * @FilePath: 自动填写简历信息/autoWrite.js
 * @Description: 内容脚本：扫描招聘网站页面中的简历表单控件，按关键词规则匹配字段语义并自动填充个人简历信息
 */

// 防止 popup 主动注入与 manifest 声明注入重复执行导致事件重复绑定
if (window.__resumeFillerLoaded) {
  // 已加载过也要能响应消息，仅跳过重初始化
} else {
  window.__resumeFillerLoaded = true;
  initResumeFiller();
}

function initResumeFiller() {
  /**
   * 字段识别规则：profileKey 对应 storage 中的存储键，keywords 覆盖各招聘站点常见写法
   * 业务背景：不同站点对同一字段的 label/name 命名差异极大（如“姓名”“真实姓名”“name”“userName”），
   * 因此采用多关键词模糊命中策略，命中最长的关键词优先，降低“邮箱”被“email验证码”误伤的概率
   */
  const FIELD_RULES = [
    { profileKey: 'name', keywords: ['姓名', '真实姓名', '名字', 'username', 'realname', 'fullname', 'name'] },
    { profileKey: 'gender', keywords: ['性别', 'gender', 'sex'] },
    { profileKey: 'birthday', keywords: ['出生年月', '出生日期', '生日', 'birthday', 'birth', 'dateofbirth'] },
    { profileKey: 'phone', keywords: ['手机号', '手机号码', '联系电话', '联系方式', '电话', 'mobile', 'phone', 'tel'] },
    { profileKey: 'email', keywords: ['电子邮箱', '邮箱', 'email', 'mail'] },
    { profileKey: 'education', keywords: ['最高学历', '学历', 'education', 'degree'] },
    { profileKey: 'school', keywords: ['毕业院校', '毕业学校', '学校名称', '学校', '院校', 'school', 'university', 'college'] },
    { profileKey: 'major', keywords: ['专业名称', '所学专业', '专业', 'major'] },
    { profileKey: 'graduation', keywords: ['毕业时间', '毕业年份', 'graduation', 'graduatetime'] },
    { profileKey: 'workYears', keywords: ['工作年限', '工作经验', '工作年份', 'workyear', 'experience', 'workexp'] },
    { profileKey: 'city', keywords: ['现居城市', '所在城市', '居住地', '现居地', '城市', 'city', 'location', 'address'] },
    { profileKey: 'expectJob', keywords: ['期望职位', '意向职位', '期望岗位', '意向岗位', 'expectjob', 'jobtitle', 'position'] },
    { profileKey: 'expectSalary', keywords: ['期望薪资', '期望月薪', '薪资要求', 'salary', 'expectsalary'] },
    { profileKey: 'advantage', keywords: ['个人优势', '自我评价', '自我介绍', '个人简介', 'advantage', 'summary', 'introduction', 'description'] }
  ];

  /**
   * 采集控件周边的语义文本：label、placeholder、name/id、相邻文本节点
   * 招聘站点多用 div+input 结构，label 常缺失，需同时参考前后兄弟节点文本
   */
  function collectFieldText(el) {
    const parts = [];
    if (el.id) {
      const label = document.querySelector(`label[for="${el.id}"]`);
      if (label) parts.push(label.textContent);
    }
    const wrappingLabel = el.closest('label');
    if (wrappingLabel) parts.push(wrappingLabel.textContent);

    parts.push(el.placeholder || '', el.name || '', el.id || '', el.getAttribute('aria-label') || '');

    // 向上找一层容器，取其前几个文本节点，覆盖“标题+输入框”的常见布局
    const container = el.closest('.form-item, .field, .ivu-form-item, .el-form-item, .ant-form-item') || el.parentElement;
    if (container) {
      const text = container.textContent || '';
      // 截断防止把整段表单文本都算进来导致误匹配
      parts.push(text.slice(0, 60));
    }
    return parts.join(' ').toLowerCase();
  }

  // 关键词匹配：按关键词长度降序，长词优先命中，避免“电话”抢先匹配“联系电话”规则外的字段
  function matchRule(el) {
    const text = collectFieldText(el);
    let best = null;
    for (const rule of FIELD_RULES) {
      const sorted = [...rule.keywords].sort((a, b) => b.length - a.length);
      for (const kw of sorted) {
        if (text.includes(kw.toLowerCase())) {
          if (!best || kw.length > best.kwLength) {
            best = { rule, kwLength: kw.length };
          }
          break;
        }
      }
    }
    return best?.rule || null;
  }

  /**
   * 通过原生 setter 赋值并派发事件。
   * 业务背景：BOSS直聘/拉勾等站点用 React/Vue 受控组件，直接 el.value = x 会被框架状态覆盖，
   * 必须调用 HTMLInputElement 原型上的 setter 再派发 input 事件，框架才能感知到值变化
   */
  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  // select 下拉框：优先按 option 文本模糊匹配（如“本科”命中“大学本科”），再按 value 精确匹配
  function fillSelect(el, value) {
    const target = String(value).toLowerCase();
    const options = [...el.options];
    let hit = options.find((o) => o.textContent.toLowerCase().includes(target) || target.includes(o.textContent.trim().toLowerCase()));
    if (!hit) hit = options.find((o) => o.value.toLowerCase() === target);
    if (hit) {
      el.value = hit.value;
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    return false;
  }

  // 单选/复选框：根据控件所在 label 或相邻文本判断是否为“男/女”等目标选项
  function fillCheckable(el, value) {
    const labelText = (el.closest('label')?.textContent || collectFieldText(el)).toLowerCase();
    if (labelText.includes(String(value).toLowerCase())) {
      if (!el.checked) el.click();
      return true;
    }
    return false;
  }

  function fillOne(el, profile) {
    if (el.disabled || el.readOnly) return false;
    // 已有值的字段跳过，避免覆盖用户手动修改过的内容
    if (el.value && el.value.trim()) return false;

    const rule = matchRule(el);
    if (!rule) return false;
    const value = profile[rule.profileKey];
    if (!value) return false;

    const tag = el.tagName.toLowerCase();
    const type = (el.type || '').toLowerCase();

    if (tag === 'select') return fillSelect(el, value);
    if (type === 'radio' || type === 'checkbox') return fillCheckable(el, value);
    if (tag === 'textarea' || tag === 'input') {
      // file/hidden/button 等控件不可填充
      if (tag === 'input' && !['', 'text', 'tel', 'email', 'number', 'date', 'month', 'url', 'search'].includes(type)) {
        return false;
      }
      setNativeValue(el, String(value));
      return true;
    }
    return false;
  }

  function fillPage(profile) {
    const fields = document.querySelectorAll('input, textarea, select');
    let filled = 0;
    fields.forEach((el) => {
      if (fillOne(el, profile)) filled++;
    });
    console.info(`[简历填充] 本次填充 ${filled} 个字段`);
    return filled;
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type !== 'FILL_RESUME') return;
    chrome.storage.local.get(null, (profile) => {
      const filled = fillPage(profile);
      sendResponse({ filled });
    });
    // 异步读取 storage，必须返回 true 保持消息通道
    return true;
  });
}
