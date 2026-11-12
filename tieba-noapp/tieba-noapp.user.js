// ==UserScript==
// @name         贴吧免客户端
// @namespace    https://tieba.baidu.com
// @version      0.2.0
// @description  在手机网页版百度贴吧上不装/不跳客户端也能正常看帖
// @match        *://tieba.baidu.com/*
// @match        *://tiebac.baidu.com/*
// @match        *://m.tieba.com/*
// @match        *://jump2.bdimg.com/*
// @match        *://c.tieba.baidu.com/*
// @match        *://wappass.baidu.com/*
// @match        *://passport.baidu.com/*
// @match        *://byokpg.smartapps.cn/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    var __host = location.hostname.toLowerCase();

    // ========== B. 登录域处理（最先执行） - 处理后直接退出脚本 ==========
    (function() {
        try {
            var host = location.hostname.toLowerCase();
            // 只在登录域处理
            if (host !== 'wappass.baidu.com' && host !== 'passport.baidu.com') {
                return; // 非登录域，继续执行脚本
            }

            // 提取 tid 的辅助函数
            function getTidFromString(str) {
                if (!str) return null;
                var match = str.match(/\/p\/(\d+)|kz=(\d+)|tid=(\d+)/i);
                if (match) {
                    return match[1] || match[2] || match[3];
                }
                return null;
            }

            // 从各种 URL 参数中提取 tid
            function extractTidFromParams() {
                try {
                    var params = ['u', 'tpl_url', 'return_url', 'jump', 'url'];
                    var search = location.search.slice(1);
                    var pairs = search.split('&');
                    for (var i = 0; i < pairs.length; i++) {
                        var idx = pairs[i].indexOf('=');
                        if (idx === -1) continue;
                        var key = pairs[i].slice(0, idx);
                        var val = pairs[i].slice(idx + 1);
                        for (var j = 0; j < params.length; j++) {
                            if (key.toLowerCase() === params[j].toLowerCase()) {
                                try { val = decodeURIComponent(val); } catch (e) {}
                                var tid = getTidFromString(val);
                                if (tid) return tid;
                            }
                        }
                    }
                } catch (e) {}
                return null;
            }

            // 从完整 URL（解码两次）中提取 tid
            function extractTidFromFullUrl() {
                try {
                    var fullUrl = decodeURIComponent(decodeURIComponent(location.href));
                    return getTidFromString(fullUrl);
                } catch (e) {}
                return null;
            }

            var tid = extractTidFromParams() || extractTidFromFullUrl();
            if (tid) {
                try {
                    var now = Date.now();
                    var jumps = JSON.parse(sessionStorage.getItem('tieba_noapp_mirror_jumps') || '{}');
                    for (var k in jumps) {
                        if (now - jumps[k] > 3000) delete jumps[k];
                    }
                    var count = (jumps[tid] || 0) + 1;
                    jumps[tid] = now;
                    sessionStorage.setItem('tieba_noapp_mirror_jumps', JSON.stringify(jumps));
                    if (count <= 1) {
                        location.replace('https://byokpg.smartapps.cn/pages/pb/pb?tid=' + tid);
                    }
                } catch (e) {
                    location.replace('https://byokpg.smartapps.cn/pages/pb/pb?tid=' + tid);
                }
            }
            // 无论如何随后 return，不执行脚本其余部分
            return;
        } catch (e) {}
    })();

    // ========== C. 镜像站处理（只注入 CSS） ==========
    (function() {
        try {
            var host = location.hostname.toLowerCase();
            if (host !== 'byokpg.smartapps.cn') {
                return; // 非镜像站，继续执行脚本
            }

            // 只注入隐藏 CSS，MutationObserver 隐藏引导元素
            var style = document.createElement('style');
            style.id = 'tieba-noapp-mirror-css';
            style.textContent = [
                '.nav-bar-wrapper,.appPromote,.appBottomPromote,.fixed_bar,',
                '[class*="__bdad-wrap"],swan-view[class*="__nestBannerAd"],swan-view[class*="__subchain-ad"],',
                '[class*="__ad"],[class*="ad-"]{display:none!important}'
            ].join('');
            if (document.head) document.head.appendChild(style);
            else document.documentElement.appendChild(style);

            function hideGuide(node) {
                try {
                    var text = node.textContent || '';
                    if (text.indexOf('打开App') !== -1 || text.indexOf('打开百度') !== -1 || text.indexOf('百度App内') !== -1) {
                        var el = node.style || node;
                        if (el.setProperty) el.setProperty('display', 'none', 'important');
                        else el.display = 'none';
                    }
                } catch (e) {}
            }

            new MutationObserver(function(muts) {
                muts.forEach(function(m) {
                    if (m.addedNodes) {
                        m.addedNodes.forEach(function(n) {
                            if (n.nodeType === 1) {
                                hideGuide(n);
                            }
                        });
                    }
                });
            }).observe(document.body || document.documentElement, { childList: true, subtree: true });

            // 不做 UA 伪装和其它拦截，return 不执行脚本其余部分
            return;
        } catch (e) {}
    })();

    // ========== 登录域/镜像站早退：不执行主逻辑 ==========
    if (__host === 'wappass.baidu.com' || __host === 'passport.baidu.com' || __host === 'byokpg.smartapps.cn') return;

    try {
        var SPOOF_UA = true;
        var STATIC_BLOCK_KEY = 'tieba_noapp_paused';
        var MAX_STATIC_BLOCK_AGE = 3600000; // 1小时
        var MIRROR_FALLBACK = true;

        // ========== 全局状态 ==========
        var blockCount = 0;
        var loginBlockCount = 0;
        var isPagePaused = false;
        var isDesktopPage = false;

        // ========== 工具函数 ==========
        function log() {
            // 生产环境不打印日志
        }

        function parseURL(url) {
            try {
                return new URL(url);
            } catch (e) {
                return null;
            }
        }

        function isAppScheme(url) {
            if (!url) return false;
            var s = url.toLowerCase();
            return s.startsWith('baiduboxapp:') ||
                   s.startsWith('com.baidu.tieba:') ||
                   s.startsWith('tiebaclient:') ||
                   s.startsWith('bdtiebalive:') ||
                   s.startsWith('intent:') ||
                   s.startsWith('bdbox:') ||
                   s.startsWith('baidu:') ||
                   s.includes('apk') ||
                   s.includes('download') ||
                   s.includes('xiazai') ||
                   s.includes('appurl=') ||
                   s.includes('market://') ||
                   s.includes('appgallery://') ||
                   s.includes('.apk');
        }

        function extractTiebaTarget(url) {
            if (!url) return null;

            try {
                // 处理 intent:// 链接
                // 格式: intent://tieba.baidu.com/p/345678#Intent;scheme=tieba;package=com.baidu.tieba;end
                if (url.toLowerCase().startsWith('intent:')) {
                    // 尝试从 Intent URI 中提取实际 URL
                    // 查找 #Intent 之前的部分作为目标
                    var intentMatch = url.match(/intent:\/\/([^\/]+)(\/[^\?#]*)?/i);
                    if (intentMatch) {
                        // 提取 host 部分
                        var host = intentMatch[1];
                        var path = intentMatch[2] || '';
                        // 如果 host 看起来像域名，构建完整 URL
                        if (host.indexOf('.') !== -1 || host.indexOf('tieba') !== -1) {
                            var protoMatch = url.match(/scheme=([^;]+)/i);
                            var scheme = protoMatch ? protoMatch[1] : 'https';
                            var targetUrl = scheme + '://' + host + path;
                            // 去除 Intent 后缀
                            targetUrl = targetUrl.replace(/#.*$/, '');
                            return targetUrl;
                        }
                    }
                }

                // 尝试从 baiduboxapp URL 中解析
                if (url.includes('baiduboxapp://')) {
                    var paramsMatch = url.match(/params=([^&]+)/);
                    if (paramsMatch) {
                        var decoded = decodeURIComponent(paramsMatch[1]);
                        try {
                            var obj = JSON.parse(decoded);
                            if (obj.appUrl) {
                                return extractTiebaTarget(obj.appUrl);
                            }
                        } catch (e) {}
                    }
                    // 直接包含 appUrl 参数
                    var appUrlMatch = url.match(/appUrl=([^&]+)/);
                    if (appUrlMatch) {
                        return extractTiebaTarget(decodeURIComponent(appUrlMatch[1]));
                    }
                }

                // 尝试从 com.baidu.tieba:// URL 中解析
                if (url.includes('com.baidu.tieba://')) {
                    // tid=xxx 或 tid:xxx
                    var tidMatch = url.match(/tid[=:](\d+)/);
                    if (tidMatch) {
                        return 'https://tieba.baidu.com/p/' + tidMatch[1];
                    }
                    // kw=xxx 或 kw:xxx
                    var kwMatch = url.match(/kw[=:]([^&\s]+)/);
                    if (kwMatch) {
                        return 'https://tieba.baidu.com/f?kw=' + decodeURIComponent(kwMatch[1]);
                    }
                    // lz=xxx (楼层)
                    var lzMatch = url.match(/lz[=:](\d+)/);
                    if (lzMatch) {
                        return 'https://tieba.baidu.com/p/' + lzMatch[1];
                    }
                    // pid=xxx (楼层)
                    var pidMatch = url.match(/pid[=:](\d+)/);
                    if (pidMatch) {
                        return 'https://tieba.baidu.com/p/' + pidMatch[1];
                    }
                }

                // 通用 tid 提取
                var tidMatch = url.match(/tid[=:\/](\d+)/i);
                if (tidMatch) {
                    return 'https://tieba.baidu.com/p/' + tidMatch[1];
                }

                // 通用 kw 提取
                var kwMatch = url.match(/kw[=:\/]([^&\s\/]+)/i);
                if (kwMatch) {
                    return 'https://tieba.baidu.com/f?kw=' + decodeURIComponent(kwMatch[1]);
                }

            } catch (e) {}
            return null;
        }

        function navigateTo(url) {
            if (!url) return false;
            try {
                window.location.href = url;
                return true;
            } catch (e) {
                try {
                    window.location.assign(url);
                    return true;
                } catch (e2) {
                    return false;
                }
            }
        }

        // ========== 登录拦截和镜像相关函数 ==========
        var LOGIN_PATTERNS = [
            'wappass.baidu.com',
            'passport.baidu.com',
            '/passport/'
        ];

        function isLoginRedirect(url) {
            if (!url) return false;
            try {
                var parsed = parseURL(url);
                if (!parsed) return false;
                var hostname = parsed.hostname.toLowerCase();
                var path = parsed.pathname.toLowerCase() + parsed.search.toLowerCase();
                var fullUrl = url.toLowerCase();

                // 1. hostname 是 wappass.baidu.com 或 passport.baidu.com
                if (hostname === 'wappass.baidu.com' || hostname === 'passport.baidu.com') {
                    return true;
                }
                // 2. 路径以 /passport 开头
                if (path.startsWith('/passport')) {
                    return true;
                }
                // 3. hostname 为 tieba 域且路径含 /login
                if ((hostname === 'tieba.baidu.com' || hostname === 'tiebac.baidu.com' || hostname === 'm.tieba.com') &&
                    (path.indexOf('/login') !== -1 || fullUrl.indexOf('/login') !== -1)) {
                    return true;
                }
                return false;
            } catch (e) {
                return false;
            }
        }

        function extractTidFromUrl(url) {
            if (!url) return null;
            try {
                // /p/数字 或 kz=数字 或 tid=数字
                var match = url.match(/\/p\/(\d+)|kz=(\d+)|tid=(\d+)/i);
                if (match) {
                    return match[1] || match[2] || match[3];
                }
            } catch (e) {}
            return null;
        }

        function isTiebaPostUrl(url) {
            if (!url) return false;
            return /\/p\/\d+|kz=\d+|tid=\d+/i.test(url);
        }

        function shouldBlockLoginRedirect(currentUrl, targetUrl) {
            // 只有在当前页面是贴吧相关时才阻止跳转登录
            if (!currentUrl || !targetUrl) return false;
            var lowerCurrent = currentUrl.toLowerCase();
            var isTiebaPage = lowerCurrent.indexOf('tieba.baidu.com') !== -1 ||
                            lowerCurrent.indexOf('tiebac.baidu.com') !== -1 ||
                            lowerCurrent.indexOf('m.tieba.com') !== -1;
            return isTiebaPage && isLoginRedirect(targetUrl);
        }

        function navigateToMirror(tid) {
            if (!tid) return false;
            var mirrorUrl = 'https://byokpg.smartapps.cn/pages/pb/pb?tid=' + tid;
            try {
                window.location.replace(mirrorUrl);
                return true;
            } catch (e) {
                try {
                    window.location.href = mirrorUrl;
                    return true;
                } catch (e2) {
                    return false;
                }
            }
        }

        function checkAndPreventLoop(tid) {
            try {
                var key = 'tieba_noapp_mirror_jump_' + tid;
                var now = Date.now();
                var jumps = JSON.parse(sessionStorage.getItem('tieba_noapp_mirror_jumps') || '{}');
                // 清理超过3秒的记录
                for (var k in jumps) {
                    if (now - jumps[k] > 3000) {
                        delete jumps[k];
                    }
                }
                var count = (jumps[tid] || 0) + 1;
                jumps[tid] = now;
                sessionStorage.setItem('tieba_noapp_mirror_jumps', JSON.stringify(jumps));
                return count;
            } catch (e) {
                return 1;
            }
        }

        // 用于记录已显示的 mirror hint（防止重复插入）
        var mirrorHintShown = {};

        function handleLoginRedirect(e, url) {
            if (isPagePaused) return;

            var currentUrl = window.location.href;
            // 只有在当前页面是贴吧帖子页（有 tid）时才阻止
            var tid = extractTidFromUrl(currentUrl);
            if (!tid || !shouldBlockLoginRedirect(currentUrl, url)) {
                return;
            }

            // 阻止跳转
            if (e && e.preventDefault) {
                e.preventDefault();
                e.stopPropagation();
            }
            loginBlockCount++;

            if (MIRROR_FALLBACK) {
                var jumpCount = checkAndPreventLoop(tid);
                if (jumpCount > 1) {
                    return; // 防循环，不再跳转
                }
                // 只插一次
                if (!mirrorHintShown[tid]) {
                    mirrorHintShown[tid] = true;
                    showMirrorHint(tid);
                }
            }
        }

        function showMirrorHint(tid) {
            // 如果已存在则不再创建
            if (document.getElementById('tieba-noapp-mirror-hint')) return;
            
            // 在 body 顶部添加 padding 避免内容被遮挡
            var bodyPaddingAdded = false;
            function addBodyPadding() {
                if (!bodyPaddingAdded && parseInt(document.body.style.paddingTop) < 45) {
                    document.body.style.setProperty('padding-top', '45px', 'important');
                    bodyPaddingAdded = true;
                }
            }
            function removeBodyPadding() {
                if (bodyPaddingAdded) {
                    document.body.style.setProperty('padding-top', '0', 'important');
                    bodyPaddingAdded = false;
                }
            }

            var hint = document.createElement('div');
            hint.id = 'tieba-noapp-mirror-hint';
            hint.innerHTML = '<span style="flex:1">登录墙拦不住了，<a href="javascript:void(0)" id="tieba-noapp-mirror-link" style="color:#fff;text-decoration:underline">点这里用免登录镜像看</a></span>' +
                '<button id="tieba-noapp-hint-close" style="background:rgba(255,255,255,0.2);border:none;color:#fff;font-size:16px;cursor:pointer;padding:0 8px;line-height:1;">&times;</button>';
            hint.style.cssText = 'position:fixed!important;top:0!important;left:0!important;right:0!important;' +
                'z-index:2147483647!important;background:#ff9800!important;color:#fff!important;' +
                'text-align:center!important;padding:8px 12px!important;font-size:13px!important;' +
                'font-family:sans-serif!important;box-shadow:0 2px 8px rgba(0,0,0,0.2)!important;' +
                'display:flex!important;align-items:center!important;justify-content:center!important;' +
                'box-sizing:border-box!important;';
            document.body.appendChild(hint);
            addBodyPadding();

            document.getElementById('tieba-noapp-mirror-link').addEventListener('click', function() {
                navigateToMirror(tid);
            });
            document.getElementById('tieba-noapp-hint-close').addEventListener('click', function() {
                hint.style.display = 'none';
                removeBodyPadding();
            });
        }

        // ========== 检测桌面版页面 ==========
        function checkDesktopPage() {
            try {
                // 电脑版页面有 window.PageData
                if (window.PageData) {
                    return true;
                }
            } catch (e) {}
            return false;
        }

        // ========== UA 伪装 ==========
        function applySpoofUA() {
            if (!SPOOF_UA) return;
            try {
                var originalUA = '';
                try {
                    originalUA = navigator.userAgent;
                } catch (e) {
                    originalUA = 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36';
                }

                var newUA = originalUA;
                if (originalUA.indexOf(' baiduboxapp/') === -1) {
                    newUA = originalUA + ' baiduboxapp/13.0.0';
                }

                Object.defineProperty(navigator, 'userAgent', {
                    get: function() {
                        return newUA;
                    },
                    set: function(val) {
                        // ignore
                    },
                    configurable: true
                });
            } catch (e) {}
        }

        // ========== 拦截 App 唤起 ==========
        function handleAppScheme(e, target) {
            if (isPagePaused) return;

            var url = target;
            blockCount++;

            // 尝试提取目标并跳转
            var webURL = extractTiebaTarget(url);
            if (webURL) {
                e.preventDefault();
                e.stopPropagation();
                navigateTo(webURL);
            }
            // 否则只阻止默认行为
        }

        // 拦截 iframe src
        function setupIframeInterception() {
            try {
                var proto = HTMLIFrameElement.prototype;
                var originalDescriptor = Object.getOwnPropertyDescriptor(proto, 'src');
                if (!originalDescriptor) return;

                Object.defineProperty(proto, 'src', {
                    get: function() {
                        try {
                            return originalDescriptor.get.call(this);
                        } catch (e) {
                            return '';
                        }
                    },
                    set: function(value) {
                        try {
                            if (isAppScheme(value)) {
                                handleAppScheme({preventDefault: function(){}, stopPropagation: function(){}}, value);
                            } else if (isLoginRedirect(value)) {
                                handleLoginRedirect({preventDefault: function(){}, stopPropagation: function(){}}, value);
                            } else {
                                originalDescriptor.set.call(this, value);
                            }
                        } catch (e) {}
                    },
                    configurable: true
                });
            } catch (e) {}
        }

        // 拦截 setAttribute
        function setupAttributeInterception() {
            try {
                var originalSetAttribute = Element.prototype.setAttribute;
                Element.prototype.setAttribute = function(name, value) {
                    try {
                        if ((name === 'src' || name === 'href') && isAppScheme(value)) {
                            handleAppScheme({preventDefault: function(){}, stopPropagation: function(){}}, value);
                            return;
                        }
                        originalSetAttribute.call(this, name, value);
                    } catch (e) {
                        originalSetAttribute.call(this, name, value);
                    }
                };
            } catch (e) {}
        }

        // 拦截 location
        function setupLocationInterception() {
            try {
                var originalAssign = window.location.assign;
                window.location.assign = function(url) {
                    try {
                        if (isAppScheme(url)) {
                            handleAppScheme({preventDefault: function(){}, stopPropagation: function(){}}, url);
                            return;
                        }
                        if (isLoginRedirect(url)) {
                            handleLoginRedirect({preventDefault: function(){}, stopPropagation: function(){}}, url);
                            return;
                        }
                        originalAssign.call(window.location, url);
                    } catch (e) {}
                };

                var originalReplace = window.location.replace;
                window.location.replace = function(url) {
                    try {
                        if (isAppScheme(url)) {
                            handleAppScheme({preventDefault: function(){}, stopPropagation: function(){}}, url);
                            return;
                        }
                        if (isLoginRedirect(url)) {
                            handleLoginRedirect({preventDefault: function(){}, stopPropagation: function(){}}, url);
                            return;
                        }
                        originalReplace.call(window.location, url);
                    } catch (e) {}
                };

                // 拦截 location.href = xxx 跳转（贴吧页常用这种方式）
                try {
                    var locDesc = Object.getOwnPropertyDescriptor(window.location, 'href');
                    if (locDesc && locDesc.set) {
                        var originalHrefSetter = locDesc.set;
                        Object.defineProperty(window.location, 'href', {
                            set: function(val) {
                                try {
                                    if (isAppScheme(val)) {
                                        handleAppScheme({preventDefault: function(){}, stopPropagation: function(){}}, val);
                                        return;
                                    }
                                    if (isLoginRedirect(val)) {
                                        handleLoginRedirect({preventDefault: function(){}, stopPropagation: function(){}}, val);
                                        return;
                                    }
                                } catch (e) {}
                                originalHrefSetter.call(window.location, val);
                            },
                            get: function() {
                                return locDesc.get.call(window.location);
                            },
                            configurable: true
                        });
                    }
                } catch (e) {}
            } catch (e) {}
        }

        // 拦截 window.open
        function setupWindowOpenInterception() {
            try {
                var originalOpen = window.open;
                window.open = function(url, name, specs) {
                    try {
                        if (isAppScheme(url)) {
                            handleAppScheme({preventDefault: function(){}, stopPropagation: function(){}}, url);
                            return null;
                        }
                        if (isLoginRedirect(url)) {
                            handleLoginRedirect({preventDefault: function(){}, stopPropagation: function(){}}, url);
                            return null;
                        }
                        return originalOpen.call(window, url, name, specs);
                    } catch (e) {
                        return originalOpen.call(window, url, name, specs);
                    }
                };
            } catch (e) {}
        }

        // 拦截 <a> 点击
        function setupClickInterception() {
            try {
                document.addEventListener('click', function(e) {
                    if (isPagePaused) return;

                    var target = e.target;
                    var anchor = target.closest ? target.closest('a') : null;
                    if (!anchor) return;

                    var href = anchor.href || '';
                    var onclick = anchor.getAttribute ? anchor.getAttribute('onclick') : '';

                    // 检查 href
                    if (href && isAppScheme(href)) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleAppScheme(e, href);
                        return;
                    }

                    // 检查登录跳转
                    if (href && isLoginRedirect(href)) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleLoginRedirect(e, href);
                        return;
                    }

                    // 检查 onclick
                    if (onclick && onclick.toLowerCase().indexOf('baiduboxapp') !== -1) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleAppScheme(e, onclick);
                        return;
                    }

                }, true);
            } catch (e) {}
        }

        // ========== 隐藏 App 引导/遮罩 ==========
        var guidenTextPatterns = [
            '打开App', 'App内查看', '打开贴吧', '去App', '立即打开',
            '下载贴吧', 'APP内打开', '在App内打开', '打开客户端',
            '下载客户端', '打开应用', '下载应用', '扫码下载',
            '用客户端打开', '打开百度App', '客户端查看', 'app内打开',
            '打开app', '下载app', '查看原网页'
        ];

        function isScriptUIElement(el) {
            // 检查是否是脚本自己的 UI 元素
            try {
                var id = el.id || '';
                var className = el.className || '';
                if (typeof className === 'string') {
                    return id.indexOf('tieba-noapp') !== -1 || className.indexOf('tieba-noapp') !== -1;
                }
            } catch (e) {}
            return false;
        }

        function isGuideElement(el) {
            if (!el || !el.textContent) return false;

            var text = el.textContent.trim();
            if (!text) return false;

            // 检查是否是引导文字
            var lowerText = text.toLowerCase();
            for (var i = 0; i < guidenTextPatterns.length; i++) {
                var pattern = guidenTextPatterns[i].toLowerCase();
                if (lowerText.indexOf(pattern) !== -1) {
                    return true;
                }
            }

            return false;
        }

        function isFixedOrSticky(el) {
            try {
                var style = window.getComputedStyle(el);
                return style.position === 'fixed' || style.position === 'sticky';
            } catch (e) {
                return false;
            }
        }

        function coversSignificantArea(el, threshold) {
            try {
                var rect = el.getBoundingClientRect();
                var viewWidth = window.innerWidth;
                var viewHeight = window.innerHeight;
                var elArea = rect.width * rect.height;
                var viewArea = viewWidth * viewHeight;
                // 覆盖 >= 阈值比例视口面积（默认 50%）
                return elArea >= viewArea * (typeof threshold === 'number' ? threshold : 0.5);
            } catch (e) {
                return false;
            }
        }

        function isOverlayMask(el) {
            // 检查是否是纯遮罩元素（没有实际内容，只是覆盖层）
            try {
                var text = el.textContent.trim();
                var children = el.children;
                // 如果没有文字且没有实质性子元素，可能是遮罩
                if (!text && children.length === 0) {
                    return true;
                }
                // 如果文字很短且都是引导类文字
                if (text.length < 200 && isGuideElement(el)) {
                    return true;
                }
                return false;
            } catch (e) {
                return false;
            }
        }

        function hideGuideElement(el) {
            try {
                el.style.setProperty('display', 'none', 'important');
            } catch (e) {
                try {
                    el.style.cssText += ';display:none!important;';
                } catch (e2) {}
            }
        }

        // ========== 恢复 body/html 样式 ==========
        function restoreBodyScroll() {
            try {
                // 恢复 html 的 overflow
                try { document.documentElement.style.setProperty('overflow', 'visible', 'important'); } catch (e) {}
                try { document.documentElement.style.setProperty('position', 'static', 'important'); } catch (e) {}
                // 恢复 body 的 overflow 和 position
                try { document.body.style.setProperty('overflow', 'visible', 'important'); } catch (e) {}
                try { document.body.style.setProperty('position', 'static', 'important'); } catch (e) {}
            } catch (e) {}
        }

        function processGuideElements() {
            try {
                // 1. 隐藏全屏遮罩（position:fixed，覆盖>=50%视口，且是引导遮罩）
                var allFixed = document.querySelectorAll('*');
                for (var fi = 0; fi < allFixed.length; fi++) {
                    var el = allFixed[fi];
                    try {
                        if (isScriptUIElement(el)) continue;
                        var style = window.getComputedStyle(el);
                        if (style.position === 'fixed' && coversSignificantArea(el)) {
                            // 如果是引导遮罩或纯遮罩
                            if (isGuideElement(el) || isOverlayMask(el)) {
                                hideGuideElement(el);
                                continue;
                            }
                        }
                    } catch (e) {}
                }

                // 2. 隐藏 class/id 中含引导相关关键词的 fixed/sticky 元素
                var selectors = [
                    '[class*="download"]:not(a):not(button)',
                    '[class*="openapp"]:not(a):not(button)',
                    '[class*="open-app"]:not(a):not(button)',
                    '[class*="app-guide"]:not(a):not(button)',
                    '[class*="guide-app"]:not(a):not(button)',
                    '[class*="launch"]:not(a):not(button)',
                    '[class*="callapp"]:not(a):not(button)',
                    '[class*="appdown"]:not(a):not(button)',
                    '[class*="banner-download"]:not(a):not(button)',
                    '[class*="tb-app"]:not(a):not(button)',
                    '[id*="download"]',
                    '[id*="openapp"]',
                    '[id*="app-guide"]',
                    '[id*="guide-app"]',
                    '[id*="appdown"]',
                    '[id*="banner"]'
                ];

                for (var si = 0; si < selectors.length; si++) {
                    try {
                        var els = document.querySelectorAll(selectors[si]);
                        for (var j = 0; j < els.length; j++) {
                            var elem = els[j];
                            if (isScriptUIElement(elem)) continue;
                            if (isFixedOrSticky(elem) && isGuideElement(elem)) {
                                hideGuideElement(elem);
                            }
                        }
                    } catch (e) {}
                }

                // 3. 隐藏底部固定栏
                try {
                    var fixedBottom = document.querySelectorAll('[style*="position: fixed"][style*="bottom"], [style*="position:fixed"][style*="bottom"]');
                    for (var k = 0; k < fixedBottom.length; k++) {
                        var fb = fixedBottom[k];
                        if (isScriptUIElement(fb)) continue;
                        if (isGuideElement(fb)) {
                            hideGuideElement(fb);
                        }
                    }
                } catch (e) {}

                // 3b. 隐藏登录墙
                try {
                    var loginEls = document.querySelectorAll('*');
                    for (var li = 0; li < loginEls.length; li++) {
                        var le = loginEls[li];
                        try {
                            if (isScriptUIElement(le)) continue;
                            var leFixed = isFixedOrSticky(le);
                            var leBig = coversSignificantArea(le, 0.3);
                            if (!leFixed && !leBig) continue;

                            // className/id 含 login/passport/tang-pass 且 fixed/sticky
                            var clsId = '';
                            try {
                                var cn = le.className;
                                clsId = (typeof cn === 'string' ? cn : '') + ' ' + (le.id || '');
                            } catch (e0) {}
                            var clsIdLow = clsId.toLowerCase();
                            if (leFixed && (clsIdLow.indexOf('login') !== -1 || clsIdLow.indexOf('passport') !== -1 || clsIdLow.indexOf('tang-pass') !== -1)) {
                                hideGuideElement(le);
                                continue;
                            }

                            // 文字型登录墙：短文本含「登录」及引导词
                            var ltxt = le.textContent || '';
                            if (ltxt.length < 300 && ltxt.indexOf('登录') !== -1 && /查看|后|继续|更多|完整|全部/.test(ltxt)) {
                                hideGuideElement(le);
                            }
                        } catch (e1) {}
                    }
                } catch (e) {}

                // 4. 恢复 body 滚动
                restoreBodyScroll();

            } catch (e) {}
        }

        // ========== 处理截断正文 ==========
        function expandTruncatedContent() {
            try {
                // 找到可能截断内容的容器
                // 识别 overflow:hidden 且可能需要展开的容器
                var allElements = document.querySelectorAll('*');
                for (var i = 0; i < allElements.length; i++) {
                    var container = allElements[i];
                    try {
                        var style = window.getComputedStyle(container);
                        // 检查是否有 overflow:hidden
                        if (style.overflow === 'hidden' || style.overflowX === 'hidden' || style.overflowY === 'hidden') {
                            // 检查是否被 max-height 限制
                            var maxHeight = style.maxHeight;
                            if (maxHeight && maxHeight !== 'none') {
                                var maxHeightVal = parseFloat(maxHeight);
                                if (maxHeightVal < 5000) {
                                    // 检查内部内容是否被截断
                                    if (container.scrollHeight > container.clientHeight + 20) {
                                        // 解锁限制
                                        try { container.style.setProperty('max-height', 'none', 'important'); } catch (e) {}
                                        try { container.style.setProperty('overflow', 'visible', 'important'); } catch (e) {}
                                        try { container.style.setProperty('overflow-y', 'visible', 'important'); } catch (e) {}
                                    }
                                }
                            }
                        }
                    } catch (e) {}
                }

                // 查找并隐藏展开按钮
                var expandPatterns = [
                    '展开全文', '查看全部', '展开', '查看更多', '阅读更多',
                    'unfold', 'expand', 'show-all', 'detail'
                ];
                var allNodes = document.querySelectorAll('button, a, [role="button"], .expand-btn, .unfold-btn, [class*="expand"], [class*="unfold"]');
                for (var j = 0; j < allNodes.length; j++) {
                    var btn = allNodes[j];
                    var text = btn.textContent.trim().toLowerCase();
                    for (var p = 0; p < expandPatterns.length; p++) {
                        if (text.indexOf(expandPatterns[p].toLowerCase()) !== -1) {
                            try { btn.style.setProperty('display', 'none', 'important'); } catch (e) {}
                            break;
                        }
                    }
                }

                // 显示被隐藏的楼层 - 使用 setProperty(...,'important') 来处理 !important 样式
                var floorSelectors = [
                    '#pblist > li',
                    '.pb_list li',
                    '[id*="pblist"] li',
                    '[class*="floor"]',
                    '.floor-item'
                ];

                for (var fs = 0; fs < floorSelectors.length; fs++) {
                    try {
                        var floors = document.querySelectorAll(floorSelectors[fs]);
                        for (var k = 0; k < floors.length; k++) {
                            var floor = floors[k];
                            try {
                                var floorStyle = window.getComputedStyle(floor);
                                if (floorStyle.display === 'none') {
                                    floor.style.setProperty('display', 'block', 'important');
                                }
                                if (floorStyle.visibility === 'hidden') {
                                    floor.style.setProperty('visibility', 'visible', 'important');
                                }
                            } catch (e) {}
                        }
                    } catch (e) {}
                }

                // 处理 #list_pager 翻页条
                try {
                    var pager = document.querySelector('#list_pager');
                    if (pager) {
                        var pagerStyle = window.getComputedStyle(pager);
                        if (pagerStyle.display === 'none') {
                            pager.style.setProperty('display', 'block', 'important');
                        }
                        if (pagerStyle.visibility === 'hidden') {
                            pager.style.setProperty('visibility', 'visible', 'important');
                        }
                    }
                } catch (e) {}

                // 也处理直接使用 id 的隐藏楼层
                var hiddenFloorIds = ['hidden-floor-2', 'hidden-floor-3'];
                for (var hf = 0; hf < hiddenFloorIds.length; hf++) {
                    try {
                        var hfEl = document.getElementById(hiddenFloorIds[hf]);
                        if (hfEl) {
                            var hfStyle = window.getComputedStyle(hfEl);
                            if (hfStyle.display === 'none') {
                                hfEl.style.setProperty('display', 'block', 'important');
                            }
                            if (hfStyle.visibility === 'hidden') {
                                hfEl.style.setProperty('visibility', 'visible', 'important');
                            }
                        }
                    } catch (e) {}
                }

            } catch (e) {}
        }

        // ========== 去除图片模糊遮罩 ==========
        function removeImageBlur() {
            try {
                var blurredImages = document.querySelectorAll('img[style*="filter: blur"], img[style*="filter:blur"]');
                for (var i = 0; i < blurredImages.length; i++) {
                    try {
                        blurredImages[i].style.filter = '';
                    } catch (e) {}
                }
            } catch (e) {}
        }

        // ========== MutationObserver 监听新节点和样式变化 ==========
        function setupMutationObserver() {
            try {
                var observer = new MutationObserver(function(mutations) {
                    if (isPagePaused) return;

                    // 节流：每批 mutation 只处理一次
                    var shouldProcess = false;
                    for (var i = 0; i < mutations.length; i++) {
                        if (mutations[i].addedNodes.length > 0 || mutations[i].type === 'attributes') {
                            shouldProcess = true;
                            break;
                        }
                    }

                    if (shouldProcess) {
                        processGuideElements();
                        expandTruncatedContent();
                        removeImageBlur();
                    }
                });

                observer.observe(document.documentElement, {
                    childList: true,
                    subtree: true,
                    attributes: true,
                    attributeFilter: ['style', 'class']
                });

                // 持续监控 body/html 样式变化
                var styleCheckInterval = setInterval(function() {
                    if (isPagePaused) return;
                    restoreBodyScroll();
                }, 500);

            } catch (e) {}
        }

        // ========== UI 按钮 ==========
        var uiButton = null;
        var uiPanel = null;
        var buttonX = window.innerWidth - 60;
        var buttonY = window.innerHeight - 120;

        function createUI() {
            try {
                // 创建按钮
                buttonX = Math.max(8, (window.innerWidth || document.documentElement.clientWidth || 360) - 52);
                buttonY = Math.max(8, (window.innerHeight || document.documentElement.clientHeight || 640) - 140);
                uiButton = document.createElement('div');
                uiButton.id = 'tieba-noapp-btn';
                uiButton.textContent = '免';
                uiButton.title = '贴吧免客户端';

                // 内联样式确保显示
                var btnStyle = uiButton.style;
                btnStyle.cssText = 'position:fixed!important;z-index:2147483647!important;' +
                    'width:36px!important;height:36px!important;' +
                    'background:rgba(0,0,0,0.5)!important;color:#fff!important;' +
                    'border-radius:18px!important;text-align:center!important;' +
                    'line-height:36px!important;font-size:14px!important;' +
                    'font-family:sans-serif!important;cursor:pointer!important;' +
                    'user-select:none!important;-webkit-user-select:none!important;' +
                    'box-shadow:0 2px 8px rgba(0,0,0,0.3)!important;' +
                    'left:' + buttonX + 'px!important;top:' + buttonY + 'px!important;';

                document.body.appendChild(uiButton);

                // 创建面板
                uiPanel = document.createElement('div');
                uiPanel.id = 'tieba-noapp-panel';
                uiPanel.style.cssText = 'position:fixed!important;z-index:2147483647!important;' +
                    'display:none!important;width:240px!important;max-width:calc(100vw - 24px)!important;box-sizing:border-box!important;' +
                    'background:#fff!important;color:#333!important;' +
                    'border-radius:8px!important;padding:16px!important;' +
                    'box-shadow:0 4px 20px rgba(0,0,0,0.3)!important;' +
                    'font-family:sans-serif!important;font-size:13px!important;' +
                    'right:12px!important;' +
                    'top:' + Math.max(10, buttonY - 230) + 'px!important;';

                uiPanel.innerHTML = '<div style="font-weight:bold;margin-bottom:12px;font-size:15px;">贴吧免客户端</div>' +
                    '<div style="margin-bottom:8px;">已拦截: <span id="tieba-noapp-count">' + blockCount + '</span> 次</div>' +
                    '<div style="margin-bottom:12px;font-size:11px;color:#666;">' +
                    'UA伪装: ' + (SPOOF_UA ? '<span style="color:#4caf50;">开启</span>' : '<span style="color:#f44336;">关闭</span>') +
                    ' <small>(伪装为百度App)</small></div>' +
                    '<button id="tieba-noapp-toggle-ua" style="display:block;width:100%;padding:8px;margin-bottom:8px;' +
                    'border:none;border-radius:4px;background:#2196f3;color:#fff;font-size:13px;cursor:pointer;">' +
                    (SPOOF_UA ? '关闭UA伪装' : '开启UA伪装') + '</button>' +
                    '<button id="tieba-noapp-pause" style="display:block;width:100%;padding:8px;' +
                    'border:1px solid #ddd;border-radius:4px;background:#fff;color:#333;font-size:13px;cursor:pointer;">本页暂停脚本</button>' +
                    (function(){var t=extractTidFromUrl(location.href);return t?'<button id="tieba-noapp-mirror" style="display:block;width:100%;padding:8px;margin-top:8px;border:none;border-radius:4px;background:#ff9800;color:#fff;font-size:13px;">用免登录镜像打开本帖</button>':'';})() +
                    '<div style="margin-top:12px;font-size:10px;color:#999;text-align:center;">刷新页面后恢复</div>';

                document.body.appendChild(uiPanel);

                // 按钮点击事件
                uiButton.addEventListener('click', function(e) {
                    e.stopPropagation();
                    var panelDisplay = uiPanel.style.display;
                    uiPanel.style.display = panelDisplay === 'none' ? 'block' : 'none';
                    document.getElementById('tieba-noapp-count').textContent = blockCount;
                });

                // UA 切换按钮
                document.getElementById('tieba-noapp-toggle-ua').addEventListener('click', function() {
                    SPOOF_UA = !SPOOF_UA;
                    try {
                        sessionStorage.setItem('tieba_noapp_spoof_ua', SPOOF_UA ? '1' : '0');
                    } catch (e) {}
                    uiPanel.querySelector('button').textContent = SPOOF_UA ? '关闭UA伪装' : '开启UA伪装';
                    uiPanel.querySelector('div:nth-child(3)').innerHTML =
                        'UA伪装: ' + (SPOOF_UA ? '<span style="color:#4caf50;">开启</span>' : '<span style="color:#f44336;">关闭</span>') +
                        ' <small>(伪装为百度App)</small>';
                });

                // 暂停按钮
                document.getElementById('tieba-noapp-pause').addEventListener('click', function() {
                    try {
                        sessionStorage.setItem(STATIC_BLOCK_KEY, Date.now().toString());
                    } catch (e) {}
                    uiPanel.style.display = 'none';
                    window.location.reload();
                });

                // 镜像按钮
                var mirrorBtn = document.getElementById('tieba-noapp-mirror');
                if (mirrorBtn) {
                    mirrorBtn.addEventListener('click', function() {
                        var tid = extractTidFromUrl(location.href);
                        if (tid) navigateToMirror(tid);
                    });
                }

                // 点击空白关闭面板
                document.addEventListener('click', function(e) {
                    if (uiPanel && uiPanel.style.display === 'block' &&
                        !uiPanel.contains(e.target) && e.target !== uiButton) {
                        uiPanel.style.display = 'none';
                    }
                });

            } catch (e) {}
        }

        // ========== 初始化 ==========
        function init() {
            // 检查是否暂停
            try {
                var paused = sessionStorage.getItem(STATIC_BLOCK_KEY);
                if (paused) {
                    var pausedTime = parseInt(paused, 10);
                    if (Date.now() - pausedTime < MAX_STATIC_BLOCK_AGE) {
                        isPagePaused = true;
                        return;
                    } else {
                        try {
                            sessionStorage.removeItem(STATIC_BLOCK_KEY);
                        } catch (e) {}
                    }
                }

                // 恢复 UA 设置
                var savedUA = sessionStorage.getItem('tieba_noapp_spoof_ua');
                if (savedUA !== null) {
                    SPOOF_UA = savedUA === '1';
                }
            } catch (e) {}

            // 应用 UA 伪装
            applySpoofUA();

            // 设置拦截
            setupIframeInterception();
            setupAttributeInterception();
            setupLocationInterception();
            setupWindowOpenInterception();
            setupClickInterception();

            // MutationObserver
            setupMutationObserver();
        }

        // DOMContentLoaded 后检查桌面版并初始化 UI
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function() {
                // 桌面版退出
                if (checkDesktopPage()) {
                    isDesktopPage = true;
                    return;
                }

                // 延迟初始化 UI，确保页面元素存在
                setTimeout(function() {
                    createUI();
                    processGuideElements();
                    expandTruncatedContent();
                    removeImageBlur();
                }, 500);

                // 再处理一次
                setTimeout(function() {
                    processGuideElements();
                    expandTruncatedContent();
                }, 2000);

                // 帖子页 3 秒后检测登录墙：楼层被隐藏且提示登录时，提示用镜像
                setTimeout(function() {
                    try {
                        if (isPagePaused) return;
                        var tid3s = extractTidFromUrl(location.href);
                        if (!tid3s) return;
                        var bodyText = document.body ? (document.body.innerText || '') : '';
                        if (/登录后查看|登录查看|登录后可查看|登录看更多/.test(bodyText)) {
                            var visibleFloors = 0;
                            var floorEls = document.querySelectorAll('#pblist>li, .pb_list li, [class*="post-item"], [class*="floor"]');
                            for (var fi3 = 0; fi3 < floorEls.length; fi3++) {
                                if (floorEls[fi3].offsetHeight > 0) visibleFloors++;
                            }
                            if (visibleFloors <= 1) {
                                showMirrorHint(tid3s);
                                var btn3s = document.getElementById('tieba-noapp-btn');
                                if (btn3s) {
                                    try { btn3s.style.setProperty('box-shadow', '0 0 0 3px #f44336', 'important'); } catch (e3s) { btn3s.style.boxShadow = '0 0 0 3px #f44336'; }
                                }
                            }
                        }
                    } catch (e) {}
                }, 3000);
            });
        } else {
            // 已经是 loaded/complete
            if (checkDesktopPage()) {
                isDesktopPage = true;
            } else {
                createUI();
                processGuideElements();
            }
        }

        // 立即初始化核心拦截（document-start）
        init();

    } catch (e) {
        // 全局错误处理，确保不影响页面
        // console.error('Tieba NoApp Error:', e);
    }

})();
