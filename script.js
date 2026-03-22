// script.js - FC模拟器核心逻辑 (终极修复版：固定时间步长循环)
// 核心：采用“固定时间步长”更新逻辑，确保游戏速度与输入事件、屏幕刷新率无关。

// 全局变量
let nesBrowser = null; // jsnes.Browser 实例
let isRomLoaded = false; // ROM加载状态标志
let isGameRunning = false; // 游戏运行状态标志
let animationFrameId = null; // 动画帧ID，用于控制循环

// ==== 正确的NES按钮索引映射 ====
const NES_BUTTON_MAP = {
    'A': 0, 'B': 1, 'SELECT': 2, 'START': 3,
    'UP': 4, 'DOWN': 5, 'LEFT': 6, 'RIGHT': 7
};
const activeKeys = {}; // 跟踪当前按下的键，防止重复触发

// ===== 初始化模拟器 =====
function initEmulator() {
    console.log('初始化FC模拟器...');
    try {
        // 创建模拟器实例，但不调用 .start()，避免内部循环冲突
        nesBrowser = new jsnes.Browser({
            container: document.getElementById("nes-screen"),
            onError: function (err) {
                console.error('jsnes错误:', err);
                updateStatus('模拟器错误');
            }
        });
        console.log('✅ 模拟器实例创建成功');

        // 加载游戏ROM
        const romUrl = './roms/super_mario.nes'; // 请确保此路径指向您真实的ROM文件
        jsnes.Browser.loadROMFromURL(romUrl, function (err, data) {
            if (err) {
                console.error('❌ ROM加载失败:', err);
                updateStatus('ROM加载失败');
                return;
            }
            console.log('✅ ROM加载成功');
            nesBrowser.loadROM(data);
            isRomLoaded = true;
            updateStatus('ROM已加载，按任意键开始');
            // ROM加载后，尝试预恢复音频上下文
            tryResumeAudio();
        });
    } catch (error) {
        console.error('❌ 模拟器初始化失败:', error);
        updateStatus('初始化失败');
    }
}

// ===== 增强的音频恢复函数 =====
function tryResumeAudio() {
    if (nesBrowser && nesBrowser.nes && nesBrowser.nes.speaker && nesBrowser.nes.speaker.audioCtx) {
        const audioCtx = nesBrowser.nes.speaker.audioCtx;
        if (audioCtx.state === 'suspended') {
            audioCtx.resume().then(() => {
                console.log('✅ 音频上下文已恢复 (预加载)');
            }).catch(e => {
                console.log('ℹ️ 音频预恢复失败，等待用户交互');
            });
        } else if (audioCtx.state === 'running') {
            console.log('✅ 音频上下文已在运行状态');
        }
    }
}

// ===== 核心：固定时间步长游戏循环 (解决加速问题的关键) =====
let lastFrameTime = 0; // 上一帧的时间戳
const fixedDeltaTime = 1000 / 60; // 每一帧游戏逻辑的目标时间（毫秒），对应 60 FPS
let accumulator = 0; // 时间累积器，用于处理帧时间差

function runGameFrame(currentTime) {
    if (!isGameRunning || !nesBrowser || !nesBrowser.nes) {
        return; // 游戏未运行，退出循环
    }

    // 初始化上一帧时间
    if (lastFrameTime === 0) {
        lastFrameTime = currentTime;
    }

    // 计算自上一帧以来的真实时间差
    let deltaTime = currentTime - lastFrameTime;
    // 避免异常大的时间差（例如：标签页切换后返回）
    if (deltaTime > 1000) {
        deltaTime = fixedDeltaTime;
    }
    lastFrameTime = currentTime;

    // 将时间差存入累积器
    accumulator += deltaTime;

    // 关键逻辑：只要累积的时间大于等于固定时间步长，就执行一次游戏逻辑更新。
    // 这确保了游戏逻辑每秒固定执行60次，与渲染和输入事件频率完全解耦。
    while (accumulator >= fixedDeltaTime) {
        nesBrowser.nes.frame(); // 执行一帧固定的游戏逻辑
        accumulator -= fixedDeltaTime; // 扣除已消耗的时间
    }

    // 每次屏幕刷新时渲染一次，使用最新的游戏状态
    if (nesBrowser.screen && nesBrowser.buffer) {
        nesBrowser.screen.render(nesBrowser.buffer);
    }

    // 请求下一帧动画
    animationFrameId = requestAnimationFrame(runGameFrame);
}

// ===== 启动游戏循环 =====
function startGameLoop() {
    if (isGameRunning) {
        return; // 防止重复启动
    }
    console.log('🎮 启动游戏循环 (固定时间步长模式)...');
    isGameRunning = true;

    // 重置时间控制变量
    lastFrameTime = 0;
    accumulator = 0;

    // 在用户首次交互时，再次尝试恢复音频（满足移动端浏览器策略）
    tryResumeAudio();

    // 启动具有固定时间步长的帧循环
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }
    animationFrameId = requestAnimationFrame(runGameFrame);
    updateStatus('游戏中 (60FPS锁定)');
}

// ===== 虚拟按键处理函数 =====
function handleKeyDown(keyName) {
    if (!isRomLoaded) {
        console.warn('ROM未加载，忽略按键');
        return;
    }
    // 首次有效按键，启动游戏循环（此函数只执行一次）
    if (!isGameRunning) {
        startGameLoop();
    }

    const buttonIndex = NES_BUTTON_MAP[keyName];
    if (buttonIndex === undefined || activeKeys[keyName]) {
        return; // 未知按键或已按下，忽略
    }

    if (nesBrowser && nesBrowser.nes) {
        nesBrowser.nes.buttonDown(1, buttonIndex);
        activeKeys[keyName] = true;
        // console.log('按下:', keyName); // 调试时可开启
    }
}

function handleKeyUp(keyName) {
    if (!isRomLoaded || !activeKeys[keyName]) {
        return;
    }
    const buttonIndex = NES_BUTTON_MAP[keyName];
    if (buttonIndex === undefined) return;

    if (nesBrowser && nesBrowser.nes) {
        nesBrowser.nes.buttonUp(1, buttonIndex);
        delete activeKeys[keyName];
        // console.log('释放:', keyName);
    }
}

// ===== 工具函数 =====
function updateStatus(message) {
    const el = document.getElementById('status-msg');
    if (el) el.textContent = message;
    const infoEl = document.querySelector('.game-info');
    if (infoEl) infoEl.textContent = message;
}

// ===== 物理键盘支持 (PC调试用) =====
const PHYSICAL_KEY_MAP = {
    'ArrowUp': 'UP',
    'ArrowDown': 'DOWN',
    'ArrowLeft': 'LEFT',
    'ArrowRight': 'RIGHT',
    'KeyZ': 'A',      // 键盘Z -> A键
    'KeyX': 'B',      // 键盘X -> B键
    'Enter': 'START',
    'ShiftRight': 'SELECT' // 右Shift -> SELECT
};
document.addEventListener('keydown', (event) => {
    const keyName = PHYSICAL_KEY_MAP[event.code];
    if (keyName) {
        handleKeyDown(keyName);
        event.preventDefault(); // 防止页面滚动
    }
});
document.addEventListener('keyup', (event) => {
    const keyName = PHYSICAL_KEY_MAP[event.code];
    if (keyName) {
        handleKeyUp(keyName);
        event.preventDefault();
    }
});

// ===== 页面加载与事件绑定 =====
window.onload = function () {
    console.log('页面加载完成，开始初始化...');
    initEmulator();

    // 为所有虚拟按键绑定事件 (跨平台：鼠标 + 触摸)
    const virtualButtons = document.querySelectorAll('.d-btn, .a-btn');
    virtualButtons.forEach(button => {
        const keyName = button.getAttribute('data-key');
        if (!keyName) return;

        // 鼠标事件 (PC)
        button.addEventListener('mousedown', function (e) {
            handleKeyDown(keyName);
            e.preventDefault();
        });
        button.addEventListener('mouseup', function (e) {
            handleKeyUp(keyName);
            e.preventDefault();
        });
        button.addEventListener('mouseleave', function (e) {
            // 鼠标移出按钮区域时也释放按键，提升操作体验
            handleKeyUp(keyName);
        });

        // 触摸事件 (Mobile)
        button.addEventListener('touchstart', function (e) {
            handleKeyDown(keyName);
            e.preventDefault();
        });
        button.addEventListener('touchend', function (e) {
            handleKeyUp(keyName);
            e.preventDefault();
        });
        button.addEventListener('touchcancel', function (e) {
            // 触摸事件被打断时也释放按键
            handleKeyUp(keyName);
        });
    });

    // 防止虚拟按键的触摸默认行为（如下拉刷新）
    document.addEventListener('touchstart', function (e) {
        if (e.target.tagName === 'BUTTON') {
            e.preventDefault();
        }
    }, { passive: false });

    console.log('初始化完成，虚拟按键已绑定。');
};