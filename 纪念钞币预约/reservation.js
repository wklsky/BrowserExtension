// ==UserScript==
// @name         纪念币预约辅助工具
// @namespace    http://tampermonkey.net/
// @version      2.4.0
// @description  纪念币预约辅助工具，支持数据导入导出、智能填充、格式验证等功能，提升预约效率
// @author       jiangbkvir
// @include      *://*.ccb.com/*
// @include      *://*.psbc.com/*
// @include      *://*.boc.cn/*
// @include      *://*.cmcoins.boc.cn/*
// @include      *://*.95559.com.cn/*
// @include      *://*.hxb.com.cn/*
// @include      *://*.icbc.com.cn/*
// @include      *://*.spdb.com.cn/*
// @include      *://*.hsbank.cc/*
// @include      *://*.startbank.com.cn/*
// @include      *://*.96262.com/*
// @include      *://*.abchina.com/*
// @include      *://*.abchina.com.cn/*
// @include      *://jiangbkvir.github.io/jinianbi/*
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-end
// @license      MIT
// @downloadURL https://update.greasyfork.org/scripts/521357/%E7%BA%AA%E5%BF%B5%E5%B8%81%E9%A2%84%E7%BA%A6%E8%BE%85%E5%8A%A9%E5%B7%A5%E5%85%B7.user.js
// @updateURL https://update.greasyfork.org/scripts/521357/%E7%BA%AA%E5%BF%B5%E5%B8%81%E9%A2%84%E7%BA%A6%E8%BE%85%E5%8A%A9%E5%B7%A5%E5%85%B7.meta.js
// ==/UserScript==



(function () {
    'use strict';

    // 重复注入防护：银行站点 SPA 切换或脚本被手动重跑时，避免生成多套面板与监听器
    if (document.getElementById('mainContainer') || document.getElementById('expandButton')) {
        return;
    }

    // 调试开关默认关闭：银行页面控制台可能被第三方采集，禁止输出完整证件号与手机号
    const DEBUG = false;
    const log = (...args) => { if (DEBUG) console.log(...args); };

    // 日志脱敏：保留前3位与后4位，中间以掩码替代
    function mask(value) {
        const text = String(value || '');
        return text.length > 7 ? `${text.slice(0, 3)}****${text.slice(-4)}` : text;
    }

    // 全局配置：可能的元素选择器列表
    const ELEMENT_SELECTORS = {
        // 姓名可能的 ID/Class/Name
        name: [
            '#custNameInput',      // 工商银行
            '#custName',
            '#customerName',
            '#name',
            '#userName',
            '#USR_NM',             // 建设银行
            '#rarewords > div.layout-right > div > div > div > input',  // 中国银行移动端
            'input.el-input__inner[maxlength="20"]',  // 农业银行移动端
            '[name="custName"]',
            '[name="customerName"]',
            '[name="userName"]',
            '[name="name"]',
            '.cust-name-input',
            '.name-input',
            '.customer-name',
            '[id*="custName"]',
            '[id*="name"]',
            '[id*="USR_NM"]'
        ],
        // 身份证可能的 ID/Class/Name
        idCard: [
            '#certNoInput',        // 工商银行
            '#certificateNo',
            '#idCard',
            '#idCardNo',
            '#certNo',
            '#CRDT_NO',            // 建设银行
            '[name="certNo"]',
            '[name="certificateNo"]',
            '[name="idCard"]',
            '[name="idCardNo"]',
            '[name="IDCardNo"]',
            '[name="identNo"]',    // 农业银行移动端
            '.information-input:nth-child(3) input.el-input__inner',  // 农业银行移动端（证件号码）
            '.cert-no-input',
            '.id-card-input',
            '.certificate-input',
            '[id*="cert"]',
            '[id*="idCard"]',
            '[id*="IdCard"]',
            '[id*="CRDT_NO"]'
        ],
        // 手机号可能的 ID/Class/Name
        mobile: [
            '#telInput',           // 工商银行
            '#mobile',
            '#phone',
            '#phoneNumber',
            '#mobileNo',
            '#tel',
            '#MBLPH_NO',           // 建设银行
            '#txt_mobile_1956715', // 中国银行PC端
            '.information-input:nth-child(4) input.el-input__inner',  // 农业银行移动端（手机号码）
            '[name="mobile"]',
            '[name="phone"]',
            '[name="phoneNumber"]',
            '[name="tel"]',
            '.mobile-input',
            '.phone-input',
            '.tel-input',
            '[id*="mobile"]',
            '[id*="phone"]',
            '[id*="tel"]',
            '[id*="MBLPH_NO"]'
        ],
        // 预约数量可能的 ID/Class/Name
        amount: [
            'input[type="number"].unm-textfield-core', // 工商银行（必须type="number"）
            '[class*="unm-textfield"][type="number"]', // 工商银行（type="number"）
            '#BOOKING_NUM',      // 建设银行
            '#amount',
            '#count',
            '#quantity',
            '#num',
            '#bookAmount',
            '#reservationAmount',
            '[name="BOOKING_NUM"]',
            '[name="amount"]',
            '[name="count"]',
            '[name="quantity"]',
            '[name="num"]',
            '[name="bookAmount"]',
            '[name="reservationAmount"]',
            '[id*="BOOKING"]',
            '[id*="amount"]',
            '[id*="count"]',
            '[id*="quantity"]',
            '[id*="num"]'
        ]
    };


    // DOM 加载完成后立即执行（不等待图片等资源）
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        // DOM 已经加载完成，直接执行
        init();
    }

    function init() {
        log('=== 纪念币预约辅助工具启动 ===');
        log('当前网站:', window.location.hostname);
        log('当前URL:', window.location.href);

        const savedState = GM_getValue('containerState', {});
        const savedPosition = GM_getValue('containerPosition', {});

        // ==================== 样式配置常量 ====================
        const STYLES = {
            // 颜色常量
            COLORS: {
                PRIMARY: '#007bff',
                SUCCESS: '#28a745',
                WARNING: '#ffc107',
                DANGER: '#ff4d4f',
                INFO: '#1890ff',
                SECONDARY: '#6c757d',
                LIGHT: '#f5f5f5',
                WHITE: '#fff',
                GRAY: '#f9f9f9',
                BORDER: '#e0e0e0',
                ERROR_BG: '#ffccc7',
                WARNING_BG: '#fffbe6'
            },

            // 输入框样式
            INPUT: {
                flex: '1',
                padding: '3px 6px',
                border: '1px solid #ddd',
                borderRadius: '3px',
                fontSize: '11px',
                minWidth: '0'
            },

            // 卡片样式
            CARD: {
                marginBottom: '6px',
                border: '1px solid #e0e0e0',
                borderRadius: '4px',
                background: '#fff',
                overflow: 'hidden'
            },

            // 序号标签样式
            INDEX_LABEL: {
                fontSize: '14px',
                color: '#fff',
                fontWeight: 'bold',
                width: '28px',
                height: '28px',
                background: '#6c757d',
                borderRadius: '4px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
            }
        };

        // ==================== UI工具函数 ====================
        const UIUtils = {
            // 应用样式到元素
            applyStyles(element, styles) {
                Object.assign(element.style, styles);
                return element;
            },

            // 创建带样式的按钮
            createButton(text, options = {}) {
                const defaults = {
                    padding: '4px 8px',
                    background: STYLES.COLORS.PRIMARY,
                    color: STYLES.COLORS.WHITE,
                    border: 'none',
                    borderRadius: '3px',
                    cursor: 'pointer',
                    fontSize: '11px'
                };

                const button = document.createElement('button');
                button.innerText = text;
                this.applyStyles(button, { ...defaults, ...options });
                return button;
            },

            // 创建图标按钮
            createIconButton(icon, options = {}) {
                const defaults = {
                    width: '32px',
                    height: '28px',
                    padding: '0',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    lineHeight: '1'
                };

                const button = document.createElement('button');
                button.innerText = icon;
                this.applyStyles(button, { ...defaults, ...options });
                return button;
            }
        };

        // ==================== 验证工具函数 ====================
        const ValidationUtils = {
            // 字段验证配置：姓名/证件/手机为必填，网点与数量可为空
            getFieldValidator(field) {
                const validators = {
                    name: (value) => !!value,
                    idCard: (value) => !!value && validateIDCard(value),
                    mobile: (value) => !!value && validateMobile(value),
                    branch: () => true,
                    // 数量选填，但填写时必须为正整数
                    amount: (value) => !value || isValidAmount(value)
                };
                return validators[field] || (() => true);
            },

            // 获取字段背景色，统一走 validator，避免校验规则出现两份实现
            getFieldBackground(field, value) {
                return this.getFieldValidator(field)(value)
                    ? STYLES.COLORS.WHITE
                    : STYLES.COLORS.ERROR_BG;
            }
        };

        // ==================== 基础验证函数 ====================
        function validateMobile(mobile) {
            return /^1[3-9]\d{9}$/.test(String(mobile || '').trim());
        }

        // 预约数量必须为正整数，避免把 0、负数、小数等无效值填入银行页面
        function isValidAmount(value) {
            return /^[1-9]\d*$/.test(String(value || '').trim());
        }

        // 18 位身份证需按 GB 11643 校验码规则验证，可拦截录入时的数字错位；15 位旧证无校验位
        const ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2];
        const ID_CHECK_CODES = ['1', '0', 'X', '9', '8', '7', '6', '5', '4', '3', '2'];

        function validateIDCard(idCard) {
            const value = String(idCard || '').trim();
            if (!/^\d{15}$|^\d{17}[\dXx]$/.test(value)) return false;
            if (value.length === 15) return true;

            const year = Number(value.slice(6, 10));
            const month = Number(value.slice(10, 12));
            const day = Number(value.slice(12, 14));
            const birthDate = new Date(year, month - 1, day);
            if (birthDate.getFullYear() !== year || birthDate.getMonth() !== month - 1 || birthDate.getDate() !== day) {
                return false;
            }

            const sum = ID_WEIGHTS.reduce((total, weight, index) => total + Number(value[index]) * weight, 0);
            return ID_CHECK_CODES[sum % 11] === value[17].toUpperCase();
        }

        // ==================== 防抖工具函数 ====================
        function debounce(func, delay) {
            let timeoutId;
            return function(...args) {
                clearTimeout(timeoutId);
                timeoutId = setTimeout(() => {
                    func.apply(this, args);
                }, delay);
            };
        }

        // ==================== 数据管理模块 ====================
        const DataManager = {
            // 保存数据
            save(data) {
                log('[保存数据] 保存数据，条数:', data.length);
                GM_setValue('formData', data);
            },

            // 检查必填字段
            checkRequiredFields(entry) {
                if (!entry.name || !entry.idCard || !entry.mobile) {
                    const missing = [];
                    if (!entry.name) missing.push('姓名');
                    if (!entry.idCard) missing.push('身份证');
                    if (!entry.mobile) missing.push('手机号');
                    return {
                        valid: false,
                        message: `请完善${missing.join('、')}信息！`
                    };
                }

                if (entry.idCard && !validateIDCard(entry.idCard)) {
                    return { valid: false, message: '身份证格式不正确，请检查！' };
                }
                if (entry.mobile && !validateMobile(entry.mobile)) {
                    return { valid: false, message: '手机号格式不正确，请检查！' };
                }
                if (entry.amount && !isValidAmount(entry.amount)) {
                    return { valid: false, message: '预约数量需为正整数，请检查！' };
                }

                return { valid: true };
            },

            // 清洗数据
            clean(dataArray) {
                const cleaned = dataArray.filter(entry => {
                    // 网点/数量已支持在卡片中编辑，仅含这两个字段的条目也应保留
                    const hasData = entry.name || entry.idCard || entry.mobile || entry.branch || entry.amount;
                    if (!hasData) {
                        log('[数据清洗] 过滤无效数据:', entry);
                    }
                    return hasData;
                });

                let idCardErrors = 0;
                let mobileErrors = 0;

                cleaned.forEach(entry => {
                    if (entry.idCard && !validateIDCard(entry.idCard)) {
                        idCardErrors++;
                    }
                    if (entry.mobile && !validateMobile(entry.mobile)) {
                        mobileErrors++;
                    }
                });

                return {
                    data: cleaned,
                    stats: {
                        total: cleaned.length,
                        idCardErrors,
                        mobileErrors
                    }
                };
            },

            // 去重数据（接受Message作为参数）
            deduplicate(dataArray, messageCallback) {
                const seen = new Set();
                const deduplicated = [];
                let duplicateCount = 0;

                dataArray.forEach(entry => {
                    if (entry.name && entry.idCard && entry.mobile) {
                        // 用序列化数组做 key，避免姓名含连字符时误判重复
                        const key = JSON.stringify([entry.name, entry.idCard, entry.mobile]);
                        if (!seen.has(key)) {
                            seen.add(key);
                            deduplicated.push(entry);
                        } else {
                            duplicateCount++;
                            log('[数据去重] 发现重复数据:', entry.name, entry.idCard, entry.mobile);
                        }
                    } else {
                        deduplicated.push(entry);
                    }
                });

                if (duplicateCount > 0 && messageCallback) {
                    log(`[数据去重] 已过滤 ${duplicateCount} 条重复数据`);
                    messageCallback(`发现 ${duplicateCount} 条重复数据，已自动去除`);
                }

                return deduplicated;
            }
        };

        // ==================== 表单卡片模块 ====================
        const FormCard = {
            // 创建卡片容器
            createCard() {
                const card = document.createElement('div');
                UIUtils.applyStyles(card, STYLES.CARD);
                return card;
            },

            // 创建序号标签
            createIndexLabel(entry, index) {
                const indexLabel = document.createElement('span');
                indexLabel.className = 'card-index-label';
                indexLabel.innerText = entry.index !== undefined ? entry.index + 1 : index + 1;
                UIUtils.applyStyles(indexLabel, STYLES.INDEX_LABEL);
                return indexLabel;
            },

            // 创建姓名按钮（接受回调参数）
            createNameButton(entry, onValidate, fillFormCallback, messageCallback) {
                const nameCopyButton = document.createElement('button');
                const displayName = entry.name || '姓名';
                nameCopyButton.innerText = displayName;
                nameCopyButton.style.cssText = `
                    padding: 4px 10px;
                    height: 28px;
                    min-width: 120px;
                    max-width: 120px;
                    line-height: 20px;
                    background: #007bff;
                    color: #fff;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: bold;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                `;

                // 更新按钮状态
                function updateButton() {
                    if (entry.name) {
                        nameCopyButton.style.display = 'inline-block';
                        nameCopyButton.innerText = entry.name;
                        nameCopyButton.style.background = STYLES.COLORS.PRIMARY;
                        nameCopyButton.style.cursor = 'pointer';
                    } else {
                        nameCopyButton.style.display = 'none';
                    }
                }

                // 点击事件
                nameCopyButton.addEventListener('click', () => {
                    if (entry.name) {
                        const validation = onValidate(entry);
                        if (validation.valid) {
                            log('[姓名按钮点击] entry:', entry);
                            fillFormCallback(entry);
                        } else {
                            messageCallback.error(validation.message);
                        }
                    }
                });

                // 初始化
                updateButton();

                return { button: nameCopyButton, updateButton };
            },

            // 创建折叠按钮
            createToggleButton(onToggle) {
                const toggleButton = UIUtils.createIconButton('▼', {
                    width: '32px',
                    height: '28px',
                    background: STYLES.COLORS.SUCCESS,
                    color: STYLES.COLORS.WHITE
                });
                // 设置 tabindex="-1"，使 Tab 键不会跳到折叠按钮
                toggleButton.setAttribute('tabindex', '-1');

                toggleButton.addEventListener('click', () => {
                    const isCollapsed = toggleButton.innerText === '▼';
                    toggleButton.innerText = isCollapsed ? '▲' : '▼';
                    onToggle(isCollapsed);
                });

                return toggleButton;
            },

            // 创建删除按钮（接受回调函数参数）
            createDeleteButton(entry, card, onDelete) {
                const deleteButton = UIUtils.createIconButton('×', {
                    background: STYLES.COLORS.DANGER,
                    fontSize: '20px'
                });
                // 设置 tabindex="-1"，使 Tab 键不会跳到删除按钮
                deleteButton.setAttribute('tabindex', '-1');

                deleteButton.addEventListener('mouseenter', () => {
                    deleteButton.style.background = '#ff7875';
                });

                deleteButton.addEventListener('mouseleave', () => {
                    deleteButton.style.background = STYLES.COLORS.DANGER;
                });

                deleteButton.addEventListener('click', () => {
                    log('[删除按钮点击] 删除索引:', entry.index);
                    onDelete(entry.index, card);
                });

                return deleteButton;
            },

            // 创建内容区域
            createContentArea(collapsed = true) {
                const contentArea = document.createElement('div');
                contentArea.style.cssText = `
                    padding: 6px 6px 6px 36px;
                    display: ${collapsed ? 'none' : 'block'};
                `;
                return contentArea;
            },

            // 创建字段行（接受回调参数）
            createFieldRow(field, label, value, entry, onUpdate, messageCallback, saveDataCallback) {
                const row = document.createElement('div');
                row.style.cssText = `
                    display: flex;
                    align-items: center;
                    margin-bottom: 4px;
                    gap: 4px;
                `;

                // 标签
                const labelEl = document.createElement('label');
                labelEl.innerText = label;
                labelEl.style.cssText = `
                    min-width: 40px;
                    font-size: 11px;
                    color: #666;
                    flex-shrink: 0;
                `;

                // 输入框
                const input = document.createElement('input');
                input.type = 'text';
                input.value = value;
                UIUtils.applyStyles(input, STYLES.INPUT);

                // 更新背景色
                function updateBackground() {
                    input.style.background = ValidationUtils.getFieldBackground(field, input.value);
                }

                // 验证字段值（不清空输入）
                function validateField() {
                    let isValid = true;
                    let errorMsg = '';

                    if (field === 'mobile' && input.value && !validateMobile(input.value)) {
                        isValid = false;
                        errorMsg = '手机号格式不正确！';
                    }
                    if (field === 'idCard' && input.value && !validateIDCard(input.value)) {
                        isValid = false;
                        errorMsg = '身份证号格式不正确！';
                    }
                    if (field === 'amount' && input.value && !isValidAmount(input.value)) {
                        isValid = false;
                        errorMsg = '预约数量需为正整数！';
                    }

                    return { isValid, errorMsg };
                }

                // 保存数据（防抖）
                const debouncedSave = debounce(() => {
                    const validation = validateField();
                    if (validation.isValid) {
                        entry[field] = input.value;
                        saveDataCallback();
                    }
                }, 500);

                // 初始化背景色
                updateBackground();

                // 失焦事件 - 只验证和提示，不清空输入
                input.addEventListener('blur', () => {
                    const validation = validateField();
                    if (validation.isValid && input.value) {
                        entry[field] = input.value;
                        messageCallback.success('数据已保存！');
                        saveDataCallback();
                    } else if (!validation.isValid) {
                        messageCallback.error(validation.errorMsg);
                    }
                    onUpdate(field, entry);
                });

                // 输入事件 - 实时更新，使用防抖保存
                input.addEventListener('input', () => {
                    entry[field] = input.value;
                    updateBackground();
                    onUpdate(field, entry);
                    debouncedSave();
                });

                // 复制按钮
                const copyButton = UIUtils.createButton('复制', {
                    padding: '2px 6px',
                    flexShrink: '0'
                });
                copyButton.className = 'copy-btn';
                // 设置 tabindex="-1"，使 Tab 键不会跳到复制按钮
                copyButton.setAttribute('tabindex', '-1');

                copyButton.addEventListener('click', async () => {
                    const inputValue = input.value;
                    log('[复制按钮点击] 字段:', field, '值:', mask(inputValue));
                    if (!inputValue) return;

                    const name = entry.name || '姓名';
                    let message = `${name} 已复制`;
                    if (field === 'idCard') message = `${name} 身份证已复制`;
                    else if (field === 'mobile') message = `${name} 手机号已复制`;

                    try {
                        // 非安全上下文或权限被拒时 navigator.clipboard 可能不存在，需回退到 execCommand
                        if (navigator.clipboard && window.isSecureContext) {
                            await navigator.clipboard.writeText(inputValue);
                        } else {
                            const textarea = document.createElement('textarea');
                            textarea.value = inputValue;
                            textarea.style.cssText = 'position:fixed;left:-9999px;top:0;';
                            document.body.appendChild(textarea);
                            textarea.select();
                            const copied = document.execCommand('copy');
                            textarea.remove();
                            if (!copied) throw new Error('execCommand 返回 false');
                        }
                        messageCallback.success(message);
                        log('[复制按钮点击] 复制成功:', message);
                    } catch (err) {
                        console.error('[复制按钮点击] 复制失败:', err);
                        messageCallback.error('复制失败，请手动选择复制！');
                    }
                });

                row.appendChild(labelEl);
                row.appendChild(input);
                row.appendChild(copyButton);

                return { row, input };
            },

            // 创建完整的卡片（接受所有回调参数）
            create(entry, index, cardContainer, data, updateAllIndexesCallback, saveDataCallback, fillFormCallback, messageCallback) {
                const card = this.createCard();
                let collapsed = true;

                // 创建头部
                const headerRow = document.createElement('div');
                headerRow.style.cssText = `
                    display: flex;
                    align-items: center;
                    padding: 6px 8px;
                    gap: 6px;
                    background: #f9f9f9;
                    border-bottom: ${collapsed ? 'none' : '1px solid #e0e0e0'};
                `;

                // 存储索引
                if (entry.index === undefined) {
                    entry.index = index;
                }

                // 添加序号
                headerRow.appendChild(this.createIndexLabel(entry, index));

                // 添加姓名按钮（传入回调参数）
                const nameButton = this.createNameButton(entry, DataManager.checkRequiredFields, fillFormCallback, messageCallback);
                headerRow.appendChild(nameButton.button);
                card.nameButtonUpdate = nameButton.updateButton;

                // 添加折叠按钮
                const toggleButton = this.createToggleButton((isCollapsed) => {
                    collapsed = !isCollapsed;
                    headerRow.style.borderBottom = collapsed ? 'none' : '1px solid #e0e0e0';
                    contentArea.style.display = collapsed ? 'none' : 'block';
                });
                headerRow.appendChild(toggleButton);

                // 添加删除按钮（传入回调函数）
                headerRow.appendChild(this.createDeleteButton(entry, card, (idx, card) => {
                    data.splice(idx, 1);
                    card.remove();
                    updateAllIndexesCallback();
                    messageCallback.success('表单已删除！');
                    saveDataCallback();
                }));

                card.appendChild(headerRow);

                // 更新错误提示
                function updateErrorLabel() {
                    const hasEmptyRequired = !entry.name || !entry.idCard || !entry.mobile;
                    const hasFormatError = (entry.idCard && !validateIDCard(entry.idCard)) ||
                                          (entry.mobile && !validateMobile(entry.mobile));

                    if (hasEmptyRequired || hasFormatError) {
                        headerRow.style.background = STYLES.COLORS.ERROR_BG;
                    } else {
                        headerRow.style.background = STYLES.COLORS.GRAY;
                    }
                }

                // 初始化时检查
                updateErrorLabel();

                // 创建内容区域
                const contentArea = this.createContentArea(collapsed);
                card.appendChild(contentArea);

                // 展示全部预约字段：网点与数量此前仅存数据不展示，导入后无法修正
                const fields = ['name', 'idCard', 'mobile', 'branch', 'amount'];
                const labels = ['姓名', '身份证', '手机号', '网点', '数量'];

                fields.forEach((field, idx) => {
                    const { row } = this.createFieldRow(field, labels[idx], entry[field], entry, (field, entry) => {
                        if (field === 'name') {
                            nameButton.updateButton();
                        }
                        updateErrorLabel();
                    }, messageCallback, saveDataCallback);
                    contentArea.appendChild(row);
                });

                cardContainer.appendChild(card);

                return card;
            }
        };

        // 创建表单容器
        const container = document.createElement('div');
        container.style.position = 'fixed';
        container.style.width = '280px';
        container.style.maxHeight = '60vh';
        container.style.padding = '0';
        container.style.background = 'rgba(249, 249, 249, .9)';
        container.style.border = '1px solid #ddd';
        container.style.borderRadius = '6px';
        container.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)';
        container.style.zIndex = '9999';
        container.id = 'mainContainer';
        container.style.fontSize = '12px';
        container.style.display = 'flex';
        container.style.flexDirection = 'column';

        // 创建卡片容器（可滚动）
        const cardContainer = document.createElement('div');
        cardContainer.id = 'formContainer';
        cardContainer.style.flex = '1';
        cardContainer.style.overflowY = 'auto';
        cardContainer.style.padding = '0';

        // 自定义滚动条样式
        const style = document.createElement('style');
        style.textContent = `
            #formContainer::-webkit-scrollbar {
                width: 8px;
            }
            #formContainer::-webkit-scrollbar-track {
                background: #f1f1f1;
                border-radius: 4px;
            }
            #formContainer::-webkit-scrollbar-thumb {
                background: #888;
                border-radius: 4px;
            }
            #formContainer::-webkit-scrollbar-thumb:hover {
                background: #555;
            }
        `;
        document.head.appendChild(style);

        function ensureInViewport(element) {
            const rect = element.getBoundingClientRect();
            const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
            const viewportHeight = window.innerHeight || document.documentElement.clientHeight;

            let needsAdjustment = false;
            let newTop = rect.top;
            let newLeft = rect.left;

            if (rect.top < 0) {
                newTop = 10;
                needsAdjustment = true;
            }

            if (rect.bottom > viewportHeight) {
                newTop = viewportHeight - rect.height - 10;
                needsAdjustment = true;
            }

            if (rect.left < 0) {
                newLeft = 10;
                needsAdjustment = true;
            }

            if (rect.right > viewportWidth) {
                newLeft = viewportWidth - rect.width - 10;
                needsAdjustment = true;
            }

            if (needsAdjustment) {
                element.style.top = newTop + 'px';
                element.style.left = newLeft + 'px';
                element.style.right = 'auto';
                element.style.transform = 'none';
            }

            return needsAdjustment;
        }

        if (savedPosition.top !== undefined) {
            container.style.top = savedPosition.top;
            container.style.right = 'auto';
            container.style.left = savedPosition.left || 'auto';
            container.style.transform = 'none';

            document.body.appendChild(container);
            ensureInViewport(container);
        } else {
            container.style.top = '50%';
            container.style.right = '0';
            container.style.transform = 'translateY(-50%)';
        }

        let isDragging = false;
        let currentX;
        let currentY;
        let initialX;
        let initialY;
        let xOffset = 0;
        let yOffset = 0;
        let draggedElement = null;

        container.addEventListener('mousedown', dragStart);
        document.addEventListener('mousemove', drag);
        document.addEventListener('mouseup', dragEnd);

        container.addEventListener('touchstart', dragStart, { passive: false });
        document.addEventListener('touchmove', drag, { passive: false });
        document.addEventListener('touchend', dragEnd);

        function dragStart(e) {
            // 允许从展开按钮拖拽
            const expandButton = e.target.closest('#expandButton');
            if (expandButton) {
                draggedElement = expandButton;
            } else {
                // 检查是否点击在交互元素上（如输入框、复制按钮等），如果是则不触发拖拽
                const interactiveElements = e.target.closest('input, .copy-btn, [role="button"]:not(#expandButton)');
                if (interactiveElements) return;

                // 允许从容器的其他区域拖拽（例如面板头部）
                if (!container.contains(e.target)) return;
                
                draggedElement = container;
            }
            const rect = draggedElement.getBoundingClientRect();
            const clientY = e.type === 'touchstart' ? e.touches[0].clientY : e.clientY;
            const clientX = e.type === 'touchstart' ? e.touches[0].clientX : e.clientX;

            draggedElement.dataset.startX = clientX;
            draggedElement.dataset.startY = clientY;
            draggedElement.dataset.wasDragging = 'false';

            draggedElement.style.transition = 'none';

            const style = window.getComputedStyle(draggedElement);
            xOffset = 0;
            yOffset = 0;
            // transform 为 none 时部分内核构造矩阵会抛错，导致整个拖拽初始化中断
            if (style.transform && style.transform !== 'none') {
                try {
                    const matrix = typeof DOMMatrix === 'function'
                        ? new DOMMatrix(style.transform)
                        : new WebKitCSSMatrix(style.transform);
                    xOffset = matrix.m41;
                    yOffset = matrix.m42;
                } catch (error) {
                    console.error('[拖拽] 解析 transform 失败:', error);
                }
            }

            if (e.type === 'touchstart') {
                initialX = e.touches[0].clientX - xOffset;
                initialY = e.touches[0].clientY - yOffset;
            } else {
                initialX = e.clientX - xOffset;
                initialY = e.clientY - yOffset;
            }

            isDragging = true;
            draggedElement.style.cursor = 'move';
        }

        function drag(e) {
            if (isDragging && draggedElement) {
                e.preventDefault();

                let clientX, clientY;

                if (e.type === 'touchmove') {
                    clientX = e.touches[0].clientX;
                    clientY = e.touches[0].clientY;
                } else {
                    clientX = e.clientX;
                    clientY = e.clientY;
                }

                currentX = clientX - initialX;
                currentY = clientY - initialY;

                const rect = draggedElement.getBoundingClientRect();
                const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
                const viewportHeight = window.innerHeight || document.documentElement.clientHeight;

                let newX = currentX;
                let newY = currentY;

                const computedStyle = window.getComputedStyle(draggedElement);
                const parsedTop = parseFloat(computedStyle.top);
                const parsedLeft = parseFloat(computedStyle.left);
                const originalTop = Number.isFinite(parsedTop) ? parsedTop : rect.top;
                const originalLeft = Number.isFinite(parsedLeft) ? parsedLeft : rect.left;

                let actualTop = originalTop + newY;
                let actualLeft = originalLeft + newX;

                if (actualTop < 0) {
                    newY = -originalTop;
                }
                if (actualTop + rect.height > viewportHeight) {
                    newY = viewportHeight - rect.height - originalTop;
                }
                if (actualLeft < 0) {
                    newX = -originalLeft;
                }
                if (actualLeft + rect.width > viewportWidth) {
                    newX = viewportWidth - rect.width - originalLeft;
                }

                xOffset = newX;
                yOffset = newY;

                setTranslate(newX, newY, draggedElement);

                if (Math.abs(newX) > 5 || Math.abs(newY) > 5) {
                    draggedElement.dataset.wasDragging = 'true';
                }
            }
        }

        function setTranslate(xPos, yPos, el) {
            el.style.transform = `translate3d(${xPos}px, ${yPos}px, 0)`;
        }

        function dragEnd(e) {
            if (isDragging && draggedElement) {
                initialX = currentX;
                initialY = currentY;
                isDragging = false;
                draggedElement.style.cursor = 'default';

                const endX = e.type === 'touchend' ? e.changedTouches[0].clientX : e.clientX;
                const endY = e.type === 'touchend' ? e.changedTouches[0].clientY : e.clientY;
                const startX = parseFloat(draggedElement.dataset.startX) || endX;
                const startY = parseFloat(draggedElement.dataset.startY) || endY;
                const distance = Math.sqrt(Math.pow(endX - startX, 2) + Math.pow(endY - startY, 2));

                if (distance > 5) {
                    draggedElement.dataset.wasDragging = 'true';
                }

                const rect = draggedElement.getBoundingClientRect();
                draggedElement.style.top = rect.top + 'px';
                draggedElement.style.left = rect.left + 'px';
                draggedElement.style.right = 'auto';
                draggedElement.style.transform = 'none';

                let needSnap = false;
                let buttonElement = null;
                if (draggedElement.id === 'expandButton') {
                    const viewportWidth = window.innerWidth;
                    const buttonCenter = rect.left + rect.width / 2;
                    const buttonWidth = rect.width;

                    const middleThreshold = 100;
                    const distanceToLeft = buttonCenter;
                    const distanceToRight = viewportWidth - buttonCenter;

                    if (distanceToLeft > middleThreshold && distanceToRight > middleThreshold) {
                        needSnap = true;
                        const snapToLeft = distanceToLeft < distanceToRight;

                        buttonElement = draggedElement;

                        buttonElement.style.transition = 'left 0.3s ease-out';

                        setTimeout(() => {
                            if (buttonElement) {
                                if (snapToLeft) {
                                    buttonElement.style.left = '10px';
                                } else {
                                    buttonElement.style.left = (viewportWidth - buttonWidth - 10) + 'px';
                                }

                                setTimeout(() => {
                                    if (buttonElement) {
                                        buttonElement.style.transition = '';
                                    }
                                }, 300);
                            }
                        }, 10);
                    }
                }

                const adjusted = ensureInViewport(draggedElement);

                if (needSnap && buttonElement) {
                    setTimeout(() => {
                        if (buttonElement) {
                            const finalRectAfterSnap = buttonElement.getBoundingClientRect();
                            GM_setValue('containerPosition', {
                                top: finalRectAfterSnap.top + 'px',
                                left: finalRectAfterSnap.left + 'px'
                            });
                        }
                    }, 310);
                } else {
                    const finalRect = draggedElement.getBoundingClientRect();
                    GM_setValue('containerPosition', {
                        top: finalRect.top + 'px',
                        left: finalRect.left + 'px'
                    });
                }

                draggedElement = null;
            }
        }

        // 消息主题表：避免每次弹窗都重建颜色/图标映射
        const MESSAGE_THEMES = {
            success: { icon: '✓', color: '#52c41a', background: '#f6ffed', border: '#b7eb8f' },
            error: { icon: '✕', color: '#ff4d4f', background: '#fff2f0', border: '#ffccc7' },
            warning: { icon: '!', color: '#faad14', background: '#fffbe6', border: '#ffe58f' },
            info: { icon: 'i', color: '#1890ff', background: '#e6f7ff', border: '#91d5ff' }
        };

        // 统一的 Message 提示组件
        const Message = {
            container: null,
            init() {
                if (!this.container) {
                    this.container = document.createElement('div');
                    this.container.id = 'message-container';
                    this.container.style.position = 'fixed';
                    this.container.style.top = '20px';
                    this.container.style.left = '50%';
                    this.container.style.transform = 'translateX(-50%)';
                    this.container.style.zIndex = '10000';
                    this.container.style.display = 'flex';
                    this.container.style.flexDirection = 'column';
                    this.container.style.gap = '10px';
                    this.container.style.pointerEvents = 'none';
                    document.body.appendChild(this.container);
                }
            },
            show(message, type = 'success', duration = 3000) {
                this.init();

                const msg = document.createElement('div');
                msg.className = `message-${type}`;
                msg.style.pointerEvents = 'auto';
                msg.style.minWidth = '300px';
                msg.style.maxWidth = '500px';
                msg.style.padding = '12px 16px';
                msg.style.borderRadius = '6px';
                msg.style.boxShadow = '0 3px 12px rgba(0, 0, 0, 0.15)';
                msg.style.fontSize = '14px';
                msg.style.display = 'flex';
                msg.style.alignItems = 'center';
                msg.style.gap = '8px';
                msg.style.opacity = '0';
                msg.style.transform = 'translateY(-20px)';
                msg.style.transition = 'all 0.3s ease';

                const theme = MESSAGE_THEMES[type] || MESSAGE_THEMES.info;

                msg.style.background = theme.background;
                msg.style.border = `1px solid ${theme.border}`;

                const icon = document.createElement('span');
                icon.innerText = theme.icon;
                icon.style.display = 'inline-flex';
                icon.style.alignItems = 'center';
                icon.style.justifyContent = 'center';
                icon.style.width = '20px';
                icon.style.height = '20px';
                icon.style.borderRadius = '50%';
                icon.style.background = theme.color;
                icon.style.color = '#fff';
                icon.style.fontSize = '12px';
                icon.style.fontWeight = 'bold';
                icon.style.flexShrink = '0';

                const text = document.createElement('span');
                text.innerText = message;
                text.style.color = '#000';
                text.style.wordBreak = 'break-word';

                msg.appendChild(icon);
                msg.appendChild(text);
                this.container.appendChild(msg);

                // 触发动画
                requestAnimationFrame(() => {
                    msg.style.opacity = '1';
                    msg.style.transform = 'translateY(0)';
                });

                // 自动关闭；同一个 timer 变量供悬停暂停与恢复共用，避免二次悬停时清不掉旧定时器
                let timer = setTimeout(() => {
                    this.close(msg);
                }, duration);

                msg.addEventListener('mouseenter', () => {
                    clearTimeout(timer);
                });

                msg.addEventListener('mouseleave', () => {
                    timer = setTimeout(() => {
                        this.close(msg);
                    }, duration);
                });

                log(`[Message ${type.toUpperCase()}]`, message);
                return msg;
            },
            close(msg) {
                if (!msg || !msg.parentNode) return;
                msg.style.opacity = '0';
                msg.style.transform = 'translateY(-20px)';
                setTimeout(() => {
                    if (msg.parentNode) {
                        msg.parentNode.removeChild(msg);
                    }
                }, 300);
            },
            success(message, duration) {
                return this.show(message, 'success', duration);
            },
            error(message, duration) {
                return this.show(message, 'error', duration);
            },
            warning(message, duration) {
                return this.show(message, 'warning', duration);
            },
            info(message, duration) {
                return this.show(message, 'info', duration);
            }
        };


        // 存储表单数据
        const data = [];

        // 过滤不可交互及本工具自身的输入框，避免把数据填回插件面板
        function isFillable(element) {
            if (!element || element.disabled || element.readOnly || element.type === 'hidden') return false;
            if (element.closest('#mainContainer') || element.closest('#message-container')) return false;
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        }

        // 银行页面多由框架异步渲染，固定延时会在元素尚未挂载时静默失败；此处轮询并监听 DOM 变化
        function waitForElement(type, timeout = 4000) {
            return new Promise((resolve) => {
                let settled = false;
                let intervalId = null;
                let observer = null;

                const finish = (element) => {
                    if (settled) return;
                    settled = true;
                    if (intervalId !== null) clearInterval(intervalId);
                    if (observer) observer.disconnect();
                    resolve(element);
                };

                const attempt = () => {
                    const preset = ELEMENT_SELECTORS[type];
                    let element = preset ? findElement(preset) : null;
                    if (!element) element = findElementSmart(type);
                    if (element) finish(element);
                };

                attempt();
                if (settled) return;

                observer = new MutationObserver(attempt);
                observer.observe(document.documentElement, { childList: true, subtree: true });

                const startTime = Date.now();
                intervalId = setInterval(() => {
                    attempt();
                    if (!settled && Date.now() - startTime >= timeout) finish(null);
                }, 100);
            });
        }

        // 抢约高峰用户可能连续点击多张卡片；并发填充会创建多组 DOM 监听器相互干扰，需串行化
        let isFilling = false;

        // 填充表单功能
        async function fillForm(entry) {
            if (isFilling) {
                Message.warning('正在填充中，请稍候...');
                return;
            }
            isFilling = true;
            try {
                log('=== 开始填充 ===');
                log('填充内容:', {
                    name: entry.name,
                    idCard: mask(entry.idCard),
                    mobile: mask(entry.mobile),
                    branch: entry.branch,
                    amount: entry.amount
                });

                const fields = [
                    { key: 'name', label: '姓名' },
                    { key: 'idCard', label: '身份证号' },
                    { key: 'mobile', label: '手机号' },
                    { key: 'branch', label: '网点' },
                    { key: 'amount', label: '预约数量' }
                ].filter(field => entry[field.key]);

                if (fields.length === 0) {
                    Message.error('请至少填写一项信息！');
                    return;
                }

                const filled = [];
                const missing = [];
                const failed = [];

                Message.info('正在填充...');

                // 串行填充：部分银行页面在上一字段赋值后才会渲染下一字段
                for (const field of fields) {
                    const element = await waitForElement(field.key);
                    if (!element) {
                        missing.push(field.label);
                        continue;
                    }
                    if (fillElement(element, entry[field.key], field.label)) {
                        filled.push(field.label);
                    } else {
                        failed.push(field.label);
                    }
                }

                // 一次性汇总结果，避免"填充完成"早于实际填充、以及逐字段消息刷屏
                if (failed.length) {
                    Message.error(`填写失败：${failed.join('、')}，请手动输入`);
                } else if (missing.length) {
                    Message.warning(`已填充：${filled.join('、')}；未找到：${missing.join('、')}，请手动输入`);
                } else {
                    Message.success(`已填充：${filled.join('、')}`);
                }
                log('=== 填充结束 ===');
            } finally {
                isFilling = false;
            }
        }

        function findElement(selectorList) {
            for (const selector of selectorList) {
                const elements = document.querySelectorAll(selector);
                for (const element of elements) {
                    if (!isFillable(element)) continue;
                    log('[findElement] 找到元素:', selector, element);
                    return element;
                }
            }
            return null;
        }

        // 智能查找元素：按"中文业务标签/占位符 > 精确字段名 > 弱特征"打分，取得分最高的可见元素
        // 旧实现采用"首个命中即返回"，id 中泛化的 id/org/num 易把身份证填进 userid、把数量填进手机号
        const SMART_KEYWORDS = {
            name: {
                strong: ['真实姓名', '客户姓名', '姓名', 'fullname', 'realname', 'custname', 'usr_nm', 'username', 'oppacnme'],
                weak: ['name']
            },
            idCard: {
                strong: ['身份证号', '身份证号码', '身份证', '证件号码', '证件号', 'certificateno', 'certno', 'idcard', 'idnumber', 'crdt_no', 'crednumtemp'],
                weak: ['证件', 'cert'],
                exclude: ['bankid', 'branchid', 'userid']
            },
            mobile: {
                strong: ['手机号码', '手机号', '移动电话', '联系电话', '联系方式', 'mblph_no', 'cellphone', 'telephone'],
                weak: ['手机', '电话', 'mobile', 'phone', 'tel']
            },
            branch: {
                strong: ['兑换网点', '领取网点', '预约网点', '网点', 'org_name', 'outlet', 'branch'],
                weak: ['银行', '兑换', '领取', 'bank', 'org']
            },
            amount: {
                strong: ['预约数量', '兑换数量', '数量', 'booking_num'],
                weak: ['预约', '兑换', 'amount', 'count', 'quantity', 'num', '枚', '张']
            }
        };

        function findElementSmart(type) {
            log('[findElementSmart] 智能查找:', type);
            const config = SMART_KEYWORDS[type];
            if (!config) return null;

            const inputType = type === 'mobile' ? 'input[type="tel"], input[type="text"], input[type="number"]' :
                type === 'idCard' ? 'input' :
                    type === 'name' ? 'input[type="text"]' :
                        type === 'amount' ? 'input[type="number"]' :
                            'input[type="text"], select';

            const elements = document.querySelectorAll(inputType);
            let best = null;
            let bestScore = 0;

            for (const element of elements) {
                if (!isFillable(element)) continue;

                const labelText = element.labels && element.labels[0] ? element.labels[0].textContent : '';
                const text = [
                    element.id || '',
                    element.name || '',
                    element.placeholder || '',
                    element.getAttribute('aria-label') || '',
                    labelText,
                    typeof element.className === 'string' ? element.className : ''
                ].join(' ').toLowerCase();

                let score = 0;
                config.strong.forEach(keyword => { if (text.includes(keyword)) score += 10; });
                config.weak.forEach(keyword => { if (text.includes(keyword)) score += 3; });
                if (type === 'amount' && element.type === 'number') score += 5;
                if (type === 'mobile' && element.type === 'tel') score += 5;
                if (config.exclude && config.exclude.some(keyword => text.includes(keyword))) score -= 30;

                if (score > bestScore) {
                    bestScore = score;
                    best = element;
                }
            }

            log('[findElementSmart] 结果:', type, '得分:', bestScore, best);
            return best;
        }

        // 统一的填充函数（支持多种元素类型），返回是否成功，由 fillForm 汇总提示
        function fillElement(element, value, fieldName) {
            log('[fillElement] 填充字段:', fieldName, '值:', mask(value));
            try {
                const tagName = element.tagName.toLowerCase();
                log('[fillElement] 元素类型:', tagName);

                if (tagName === 'input' || tagName === 'textarea') {
                    // 走原型原生 setter，绕过 Vue/React 对 value 的劫持，确保框架能感知变更
                    const proto = tagName === 'input' ? window.HTMLInputElement.prototype : window.HTMLTextAreaElement.prototype;
                    Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value);
                    // 不派发 blur：部分银行页面会在 blur 时立即触发校验甚至提交
                    ['input', 'change'].forEach(eventType => {
                        element.dispatchEvent(new Event(eventType, { bubbles: true, cancelable: true }));
                    });
                    return true;
                }

                if (tagName === 'div' || element.hasAttribute('contenteditable')) {
                    element.textContent = value;
                    if (element.hasAttribute('contenteditable')) {
                        ['input', 'change'].forEach(eventType => {
                            element.dispatchEvent(new Event(eventType, { bubbles: true }));
                        });
                    }
                    return true;
                }

                if (tagName === 'select') {
                    const valueLower = String(value).toLowerCase();
                    const options = Array.from(element.querySelectorAll('option'));
                    // 精确匹配优先，避免 "1" 被模糊匹配到 "10"
                    let matched = options.find(option =>
                        (option.value || '').toLowerCase() === valueLower ||
                        (option.textContent || '').trim().toLowerCase() === valueLower
                    );
                    if (!matched) {
                        matched = options.find(option => {
                            const text = (option.textContent || '').trim().toLowerCase();
                            return valueLower.length >= 2 && (text.includes(valueLower) || valueLower.includes(text));
                        });
                    }
                    element.value = matched ? matched.value : value;
                    element.dispatchEvent(new Event('change', { bubbles: true }));
                    return true;
                }

                element.setAttribute('value', value);
                return true;

            } catch (error) {
                console.error('[fillElement] 填充错误:', error);
                return false;
            }
        }

        // 创建单个表单（卡片样式）- 使用 FormCard 模块
        function createForm(entry, index) {
            FormCard.create(entry || { name: '', mobile: '', idCard: '', branch: '', amount: '', index: null }, index, cardContainer, data, updateAllIndexes, saveData, fillForm, Message);
        }

        function saveData() {
            DataManager.save(data);
        }

        // 更新所有卡片的序号
        function updateAllIndexes() {
            const indexLabels = cardContainer.querySelectorAll('.card-index-label');
            indexLabels.forEach((label, index) => {
                label.innerText = index + 1;  // 显示时 +1
            });

            // 更新数据中的 index 字段为当前数组索引
            data.forEach((entry, index) => {
                entry.index = index;  // 存储数组索引
            });

            // 同步添加按钮上的条数徽标，人多时便于核对人数
            const addBtn = document.getElementById('addEntryButton');
            if (addBtn) {
                addBtn.innerText = data.length > 0 ? `+ 添加(${data.length})` : '+ 添加';
            }
        }

        // 添加按钮组（放置按钮）
        function addButtons() {
            const buttonsContainer = document.createElement('div');
            buttonsContainer.id = 'buttonsContainer';
            buttonsContainer.style.padding = '6px';
            buttonsContainer.style.display = 'flex';
            buttonsContainer.style.gap = '4px';
            buttonsContainer.style.background = '#f5f5f5';
            buttonsContainer.style.borderTop = '1px solid #e0e0e0';
            buttonsContainer.style.flexShrink = '0';

            // 添加表单按钮
            const addButton = document.createElement('button');
            addButton.id = 'addEntryButton';
            addButton.innerText = '+ 添加';
            addButton.style.padding = '4px 8px';
            addButton.style.background = '#28a745';
            addButton.style.color = '#fff';
            addButton.style.border = 'none';
            addButton.style.borderRadius = '3px';
            addButton.style.cursor = 'pointer';
            addButton.style.fontSize = '11px';
            addButton.style.flex = '1';

            addButton.addEventListener('click', () => {
                log('[添加按钮点击] 尝试添加新表单');

                // 如果已有数据，校验最后一条数据是否完整
                if (data.length > 0) {
                    const lastEntry = data[data.length - 1];
                    const validation = DataManager.checkRequiredFields(lastEntry);
                    if (!validation.valid) {
                        log('[添加按钮点击] 校验失败:', validation.message);
                        Message.error(validation.message);
                        return;
                    }
                }

                const newEntry = { name: '', mobile: '', idCard: '', branch: '', amount: '', index: data.length };
                data.push(newEntry);
                createForm(newEntry, data.length);
                updateAllIndexes();
                saveData();
                log('[添加按钮点击] 添加成功，当前数据总数:', data.length);
            });

            // 导出按钮
            const exportButton = document.createElement('button');
            exportButton.innerText = '导出';
            exportButton.style.padding = '4px 8px';
            exportButton.style.background = '#007bff';
            exportButton.style.color = '#fff';
            exportButton.style.border = 'none';
            exportButton.style.borderRadius = '3px';
            exportButton.style.cursor = 'pointer';
            exportButton.style.fontSize = '11px';
            exportButton.style.flex = '1';

            exportButton.addEventListener('click', () => {
                log('[导出按钮点击] 导出数据，总数:', data.length);
                // 只导出5个字段，排除 index 等内部字段
                const exportData = data.map(entry => ({
                    name: entry.name || '',
                    idCard: entry.idCard || '',
                    mobile: entry.mobile || '',
                    branch: entry.branch || '',
                    amount: entry.amount || ''
                }));
                const jsonData = JSON.stringify(exportData, null, 2);
                const blob = new Blob([jsonData], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `form_data_${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                log('[导出按钮点击] 导出完成');
            });

            // 导入按钮
            const importButton = document.createElement('button');
            importButton.innerText = '导入';
            importButton.style.padding = '4px 8px';
            importButton.style.background = '#ffc107';
            importButton.style.color = '#000';
            importButton.style.border = 'none';
            importButton.style.borderRadius = '3px';
            importButton.style.cursor = 'pointer';
            importButton.style.fontSize = '11px';
            importButton.style.flex = '1';

            importButton.addEventListener('click', () => {
                log('[导入按钮点击] 开始导入流程');
                if (confirm('导入会覆盖现有数据，确定导入吗？')) {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = '.json';
                    input.addEventListener('change', (event) => {
                        const file = event.target.files[0];
                        if (file) {
                            log('[导入按钮点击] 读取文件:', file.name);
                            const reader = new FileReader();
                            reader.onload = (e) => {
                                try {
                                    let importedData = JSON.parse(e.target.result);

                                    // 数据类型校验：确保导入的是数组
                                    if (!Array.isArray(importedData)) {
                                        console.error('[导入校验] 导入的数据不是数组');
                                        Message.error('导入的文件格式不正确：数据必须是数组格式！');
                                        return;
                                    }

                                    log('[导入按钮点击] 解析数据成功，条数:', importedData.length);

                                    // 空数据检查
                                    if (importedData.length === 0) {
                                        Message.warning('导入的数据为空！');
                                        return;
                                    }

                                    // 使用 cleanData 函数过滤无效数据并统计
                                    const cleanResult = DataManager.clean(importedData);
                                    log('[数据清洗] 清洗后数据条数:', cleanResult.stats.total);

                                    // 使用 deduplicateData 函数去重
                                    const finalData = DataManager.deduplicate(cleanResult.data, Message.warning.bind(Message));

                                    // 显示格式错误统计
                                    if (cleanResult.stats.idCardErrors > 0 || cleanResult.stats.mobileErrors > 0) {
                                        log(`[数据统计] 身份证格式错误: ${cleanResult.stats.idCardErrors} 条, 手机号格式错误: ${cleanResult.stats.mobileErrors} 条`);
                                    }

                                    // 清空现有数据和界面
                                    data.length = 0;
                                    cardContainer.innerHTML = '';
                                    const buttonsContainer = document.getElementById('buttonsContainer');
                                    if (buttonsContainer) {
                                        buttonsContainer.remove();
                                    }
                                    addButtons();

                                    // 重新创建所有卡片
                                    finalData.forEach((entry, idx) => {
                                        data.push(entry);
                                        createForm(entry, idx);
                                    });
                                    updateAllIndexes();
                                    saveData();
                                    log('[导入按钮点击] 导入完成，当前数据总数:', data.length);
                                    Message.success(`已导入 ${data.length} 条数据！`);
                                } catch (error) {
                                    console.error('[导入按钮点击] 解析失败:', error);
                                    Message.error('导入的文件格式不正确！');
                                }
                            };
                            reader.readAsText(file);
                        }
                    });
                    input.click();
                }
            });

            // 收起按钮
            const collapseButton = document.createElement('button');
            collapseButton.innerText = '收起';
            collapseButton.style.padding = '4px 8px';
            collapseButton.style.background = '#6c757d';
            collapseButton.style.color = '#fff';
            collapseButton.style.border = 'none';
            collapseButton.style.borderRadius = '3px';
            collapseButton.style.cursor = 'pointer';
            collapseButton.style.fontSize = '11px';
            collapseButton.style.flex = '1';

            collapseButton.addEventListener('click', () => {
                // 先将容器的 transform 转换为绝对位置（如果容器刚被拖动过）
                if (container.style.transform && container.style.transform !== 'none') {
                    const rect = container.getBoundingClientRect();
                    container.style.top = rect.top + 'px';
                    container.style.left = rect.left + 'px';
                    container.style.right = 'auto';
                    container.style.transform = 'none';
                }

                // 获取容器当前位置和尺寸
                const containerRect = container.getBoundingClientRect();
                const viewportWidth = window.innerWidth;

                // 先显示按钮以获取其宽度
                expandButton.style.display = 'inline-block';
                expandButton.style.visibility = 'hidden';
                const buttonWidth = expandButton.offsetWidth;
                expandButton.style.visibility = 'visible';

                container.style.display = 'none';  // 收起表单容器
                expandButton.style.display = 'inline-block';  // 显示展开按钮

                // 判断容器在屏幕左侧还是右侧
                // 如果容器右边缘在屏幕右半部分，按钮在容器右边缘；否则在容器左边缘
                const isOnRightSide = containerRect.right > viewportWidth / 2;

                let buttonLeft;
                if (isOnRightSide) {
                    // 容器在右侧，按钮在容器右边缘
                    buttonLeft = containerRect.right - buttonWidth;
                } else {
                    // 容器在左侧，按钮在容器左边缘
                    buttonLeft = containerRect.left;
                }

                expandButton.style.top = containerRect.top + 'px';
                expandButton.style.left = buttonLeft + 'px';
                expandButton.style.right = 'auto';
                expandButton.style.transform = 'none';

                // 保存容器位置和按钮位置信息
                GM_setValue('containerState', { collapsed: true });
                GM_setValue('containerPosition', {
                    top: containerRect.top + 'px',
                    left: containerRect.left + 'px',  // 容器左边缘
                    buttonLeft: buttonLeft + 'px',      // 按钮位置
                    isOnRightSide: isOnRightSide
                });
            });

            buttonsContainer.appendChild(addButton);
            buttonsContainer.appendChild(exportButton);
            buttonsContainer.appendChild(importButton);
            buttonsContainer.appendChild(collapseButton);

            // 按钮栏追加在卡片列表之后
            container.appendChild(buttonsContainer);
        }

        // 展开按钮
        const expandButton = document.createElement('button');
        expandButton.id = 'expandButton'; // 添加 id 用于拖动识别
        expandButton.innerText = '📋';
        expandButton.style.padding = '6px 10px';
        expandButton.style.background = '#28a745';
        expandButton.style.color = '#fff';
        expandButton.style.border = 'none';
        expandButton.style.borderRadius = '6px';
        expandButton.style.cursor = 'move'; // 改为 move，因为可以拖动
        expandButton.style.fontSize = '14px';
        expandButton.style.position = 'fixed';
        expandButton.style.zIndex = '9998';
        expandButton.style.transition = 'left 0.3s ease-out'; // 添加平滑过渡
        expandButton.title = '展开工具（可拖动）';

        // 根据保存的状态设置初始显示状态
        if (savedState.collapsed) {
            expandButton.style.display = 'inline-block';
            // 恢复展开按钮的位置
            if (savedPosition.top !== undefined) {
                expandButton.style.top = savedPosition.top;
                expandButton.style.right = 'auto';
                expandButton.style.left = savedPosition.left || 'auto';
                expandButton.style.transform = 'none';
            } else {
                expandButton.style.top = '50%';
                expandButton.style.right = '0';
                expandButton.style.transform = 'translateY(-50%)';
            }
        } else {
            expandButton.style.display = 'none';
        }

        expandButton.addEventListener('click', (e) => {
            // 如果刚刚在拖动，不触发点击
            if (expandButton.dataset.wasDragging === 'true') {
                expandButton.dataset.wasDragging = 'false';
                return;
            }

            // 获取按钮当前位置和容器宽度
            const btnRect = expandButton.getBoundingClientRect();
            const containerWidth = container.offsetWidth;
            const viewportWidth = window.innerWidth;

            container.style.display = 'block';  // 展开表单容器
            expandButton.style.display = 'none';  // 隐藏展开按钮

            // 使用按钮当前位置判断在容器哪一侧（而不是保存的值）
            // 这样即使按钮被拖动到中间，也能正确判断
            const btnCenter = btnRect.left + btnRect.width / 2;
            const isOnRightSide = btnCenter > viewportWidth / 2;

            let containerLeft;
            if (isOnRightSide) {
                // 按钮在容器右边缘
                containerLeft = btnRect.left - (containerWidth - btnRect.width);
            } else {
                // 按钮在容器左边缘
                containerLeft = btnRect.left;
            }

            // 设置容器位置
            container.style.top = btnRect.top + 'px';
            container.style.left = containerLeft + 'px';
            container.style.right = 'auto';
            container.style.transform = 'none';

            // 保存展开状态和容器位置
            GM_setValue('containerState', { collapsed: false });
            GM_setValue('containerPosition', {
                top: btnRect.top + 'px',
                left: containerLeft + 'px',
                buttonLeft: btnRect.left + 'px',
                isOnRightSide: isOnRightSide
            });

            // 展开后确保容器在视口内
            setTimeout(() => {
                const adjusted = ensureInViewport(container);
                if (adjusted) {
                    const finalRect = container.getBoundingClientRect();
                    GM_setValue('containerPosition', {
                        top: finalRect.top + 'px',
                        left: finalRect.left + 'px',
                        isOnRightSide: isOnRightSide
                    });
                }
            }, 10);
        });

        // 为展开按钮添加拖动事件监听
        expandButton.addEventListener('mousedown', dragStart);
        expandButton.addEventListener('touchstart', dragStart, { passive: false });

        // 添加展开按钮到 body
        document.body.appendChild(expandButton);

        // 视口变化时校正位置；监听注册放在 expandButton 声明之后，避免暂时性死区
        window.addEventListener('resize', () => {
            ensureInViewport(container);
            if (expandButton.style.display !== 'none') {
                ensureInViewport(expandButton);
            }
        });

        // 如果展开按钮可见，确保它在视口内
        if (savedState.collapsed) {
            ensureInViewport(expandButton);
        }

        // 先完成 DOM 组装，后续数据渲染时卡片已在文档中，updateAllIndexes 才能正确刷新序号
        container.appendChild(cardContainer);
        addButtons();

        let savedData = GM_getValue('formData', []);
        log('[数据初始化] 保存的数据:', savedData);
        log('[数据初始化] 数据类型:', typeof savedData);

        if (!savedData || savedData.length === 0) {
            log('[数据初始化] 没有找到保存的数据或数据为空');
        } else {
            try {
                // 如果保存的数据是字符串，需要解析
                let parsedData = typeof savedData === 'string' ? JSON.parse(savedData) : savedData;

                // 数据类型校验
                if (!Array.isArray(parsedData)) {
                    console.error('[数据初始化] 保存的数据不是数组');
                    Message.error('保存的数据格式错误！');
                    parsedData = [];
                } else {
                    log('[数据初始化] 解析后的数据:', parsedData);
                    log('[数据初始化] 数据条数:', parsedData.length);

                    // 使用 cleanData 函数清洗数据
                    const cleanResult = DataManager.clean(parsedData);
                    log('[数据初始化] 清洗后数据条数:', cleanResult.stats.total);

                    // 使用 deduplicateData 函数去重
                    const finalData = DataManager.deduplicate(cleanResult.data, Message.warning.bind(Message));

                    // 显示格式错误统计
                    if (cleanResult.stats.idCardErrors > 0 || cleanResult.stats.mobileErrors > 0) {
                        log(`[数据初始化] 身份证格式错误: ${cleanResult.stats.idCardErrors} 条, 手机号格式错误: ${cleanResult.stats.mobileErrors} 条`);
                    }

                    // 重新计算索引并创建卡片
                    finalData.forEach((entry, idx) => {
                        entry.index = idx;
                        data.push(entry);
                        createForm(entry, idx);
                    });
                    updateAllIndexes();

                    // 如果数据有变化，保存更新后的数据
                    if (finalData.length !== parsedData.length) {
                        log('[数据初始化] 数据已清洗或去重，保存更新后的数据...');
                        GM_setValue('formData', finalData);
                        Message.info('数据已自动优化！');
                    }

                    Message.success('已加载保存的数据！');
                }
            } catch (error) {
                console.error('[数据初始化] 加载数据失败:', error);
                Message.error('加载保存的数据失败！');
            }
        }

        // 确保 body 存在后再添加元素
        function addToBody() {
            if (!document.body) {
                console.warn('[初始化] body 尚未创建，延迟添加...');
                setTimeout(addToBody, 50);
                return;
            }

            // 恢复历史位置分支可能已挂载容器，避免重复 append 打断定位状态
            if (container.parentNode !== document.body) {
                document.body.appendChild(container);
            }
            log('[初始化] 主容器已添加到页面');

            // 如果之前是折叠状态，显示展开按钮
            if (savedState.collapsed) {
                container.style.display = 'none';
                expandButton.style.display = 'inline-block';
                log('[初始化] 恢复折叠状态，显示展开按钮');
            } else {
                // 卡片渲染后高度变化，重新校验容器是否仍在视口内
                ensureInViewport(container);
            }

            log('=== 纪念币预约辅助工具初始化完成 ===');
        }

        addToBody();
    }
})();
