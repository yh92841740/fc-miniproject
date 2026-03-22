// 页面加载完成后初始化
window.onload = function() {
    console.log('[NES Web] 页面加载完成，初始化核心...');
    // 初始化模拟器核心
    if (window.initNesCore) {
        window.initNesCore('./roms/super_mario.nes');
        updateStatus('ROM加载中...');
    }

    // 绑定按钮触控/点击事件
    bindControlButtons();

    // 通知父级（小程序）核心就绪
    notifyParentReady();
};

// 绑定控制按钮的按下/释放事件
function bindControlButtons() {
    // 方向键映射
    const directionButtons = {
        'btn-up': 'UP',
        'btn-down': 'DOWN',
        'btn-left': 'LEFT',
        'btn-right': 'RIGHT'
    };

    // 动作键映射
    const actionButtons = {
        'btn-a': 'A',
        'btn-b': 'B',
        'btn-select': 'SELECT',
        'btn-start': 'START'
    };

    // 绑定方向键事件
    Object.entries(directionButtons).forEach(([className, keyName]) => {
        const btn = document.querySelector(`.${className}`);
        bindButtonEvents(btn, keyName);
    });

    // 绑定动作键事件
    Object.entries(actionButtons).forEach(([className, keyName]) => {
        const btn = document.querySelector(`.${className}`);
        bindButtonEvents(btn, keyName);
    });

    // 重置按钮（可按需添加）
    // const resetBtn = document.querySelector('.btn-reset');
    // resetBtn?.addEventListener('click', () => window.nesReset());
}

// 绑定单个按钮的按下/释放事件（兼容点击和触控）
function bindButtonEvents(btn, keyName) {
    if (!btn) return;

    // 按下事件（点击/触控开始）
    btn.addEventListener('mousedown', () => window.nesPressKey(keyName));
    btn.addEventListener('touchstart', (e) => {
        e.preventDefault(); // 防止触控滚动
        window.nesPressKey(keyName);
    });

    // 释放事件（点击/触控结束）
    btn.addEventListener('mouseup', () => window.nesReleaseKey(keyName));
    btn.addEventListener('touchend', () => window.nesReleaseKey(keyName));

    // 鼠标离开按钮时释放
    btn.addEventListener('mouseleave', () => window.nesReleaseKey(keyName));
}

// 监听来自父级的消息
window.addEventListener('message', function(event) {
    const data = event.data;
    if (data && data.type) {
        console.log('[NES Web] 收到消息:', data);
        switch(data.type) {
            case 'KEYDOWN':
                window.nesPressKey(data.key);
                updateStatus(`按下按键: ${data.key}`);
                break;
            case 'KEYUP':
                window.nesReleaseKey(data.key);
                updateStatus(`释放按键: ${data.key}`);
                break;
            case 'RESET':
                window.nesReset();
                updateStatus('模拟器已重置');
                break;
        }
    }
}, false);

// 更新底部状态信息
function updateStatus(msg) {
    const statusEl = document.getElementById('status-msg');
    if (statusEl) {
        statusEl.textContent = msg;
    }
}

// 通知父级页面就绪
function notifyParentReady() {
    if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'NES_CORE_READY' }, '*');
    }
}