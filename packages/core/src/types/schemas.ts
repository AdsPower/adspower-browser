import { z } from 'zod';

// Proxy Config Schema
const userProxyConfigSchema = z.object({
    proxy_soft: z.enum([
        'brightdata', 'brightauto', 'oxylabsauto', '922S5auto',
        'ipideeauto', 'ipfoxyauto', '922S5auth', 'kookauto',
        'ssh', 'other', 'no_proxy'
    ]).describe('The proxy soft of the browser'),
    proxy_type: z.enum(['http', 'https', 'socks5', 'no_proxy']).optional(),
    proxy_host: z.string().optional().describe('The proxy host of the browser, eg: 127.0.0.1'),
    proxy_port: z.string().optional().describe('The proxy port of the browser, eg: 8080'),
    proxy_user: z.string().optional().describe('The proxy user for proxy authentication, eg: user'),
    proxy_password: z.string().optional().describe('The proxy password for proxy authentication, eg: password'),
    proxy_url: z.string().optional().describe('This URL is used for dynamic proxy, only supports http/https/socks5 proxies. 1. By clicking this link, you can manually change the proxy IP address. 2. When multiple environments use the same proxy account, refreshing the IP will change the IP address of the same proxy account.'),
    global_config: z.enum(['0', '1']).optional().describe('The global config of the browser, default is 0')
}).describe('The user proxy config of the browser');

// Browser Kernel Config Schema — version must match type: chrome supports 92–143, ua_auto; firefox supports 100,107,114,120,123,126,129,132,135,138,141,144,ua_auto
const CHROME_VERSIONS = [
    "92", "99", "102", "105", "108", "111", "114", "115", "116", "117", "118", "119",
    "120", "121", "122", "123", "124", "125", "126", "127", "128", "129", "130", "131",
    "132", "133", "134", "135", "136", "137", "138", "139", "140", "141", "142", "143", "144", "ua_auto", "latest"
] as const;
const FIREFOX_VERSIONS = ["100", "107", "114", "120", "123", "126", "129", "132", "135", "138", "141", "144", "ua_auto", "latest"] as const;
const ALL_KERNEL_VERSIONS = [...new Set([...CHROME_VERSIONS, ...FIREFOX_VERSIONS])] as const;

const browserKernelConfigSchema = z.object({
    version: z.union(
        ALL_KERNEL_VERSIONS.map((v) => z.literal(v)) as [z.ZodLiteral<(typeof ALL_KERNEL_VERSIONS)[number]>, z.ZodLiteral<(typeof ALL_KERNEL_VERSIONS)[number]>, ...z.ZodLiteral<(typeof ALL_KERNEL_VERSIONS)[number]>[]]
    ).optional().describe('The version of the browser, must match type: chrome 92–143 or ua_auto, firefox 100,107,114,120,123,126,129,132,135,138,141,144 or ua_auto; default is ua_auto'),
    type: z.enum(['chrome', 'firefox']).optional().describe('The type of the browser, default is chrome')
}).optional().superRefine((data, ctx) => {
    if (!data) return;
    const type = data.type ?? 'chrome';
    const version = data.version;
    if (version === undefined) return;
    const validForChrome = (CHROME_VERSIONS as readonly string[]).includes(version);
    const validForFirefox = (FIREFOX_VERSIONS as readonly string[]).includes(version);
    if (type === 'chrome' && !validForChrome) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Chrome does not support version "${version}". Supported: ${CHROME_VERSIONS.join(', ')}` });
    }
    if (type === 'firefox' && !validForFirefox) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Firefox does not support version "${version}". Supported: ${FIREFOX_VERSIONS.join(', ')}` });
    }
}).describe('The browser kernel config of the browser, default is version: ua_auto, type: chrome');

// Random UA Config Schema
// ua_system_version: Mac OS X / Windows / iOS / Android / Linux = random any version of that system; omit to random across all systems
const randomUaConfigSchema = z.object({
    ua_version: z.array(z.string()).optional(),
    ua_system_version: z.array(
        z.enum([
            'Android 9', 'Android 10', 'Android 11', 'Android 12', 'Android 13', 'Android 14', 'Android 15',
            'iOS 14', 'iOS 15', 'iOS 16', 'iOS 17', 'iOS 18',
            'Windows 7', 'Windows 8', 'Windows 10', 'Windows 11',
            'Mac OS X 10', 'Mac OS X 11', 'Mac OS X 12', 'Mac OS X 13', 'Mac OS X 14', 'Mac OS X 15', 'Mac OS X 26',
            'Mac OS X', 'Windows', 'iOS', 'Android', 'Linux'
        ])
    ).optional().describe(
        'UA system version. Mac OS X / Windows / iOS / Android / Linux = random any version of that system; omit to random across all systems. e.g. ["Android 9", "iOS 14"] or ["Android", "Mac OS X"]'
    )
}).optional().describe('Random UA config (ua_version, ua_system_version). Ignored when fingerprint ua (custom UA) is set.');

// TLS cipher suite name -> hex code (valid values for tls are these hex codes, comma-separated)
export const TLS_CIPHER_SUITES = {
    TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384: '0xC02C',
    TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384: '0xC030',
    TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256: '0xC02B',
    TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256: '0xC02F',
    TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256: '0xCCA9',
    TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256: '0xCCA8',
    TLS_DHE_RSA_WITH_AES_256_GCM_SHA384: '0x009F',
    TLS_DHE_RSA_WITH_AES_128_GCM_SHA256: '0x009E',
    TLS_ECDHE_ECDSA_WITH_AES_256_CBC_SHA384: '0xC024',
    TLS_ECDHE_RSA_WITH_AES_256_CBC_SHA384: '0xC028',
    TLS_ECDHE_ECDSA_WITH_AES_256_CBC_SHA: '0xC00A',
    TLS_ECDHE_RSA_WITH_AES_256_CBC_SHA: '0xC014',
    TLS_DHE_RSA_WITH_AES_256_CBC_SHA256: '0x006B',
    TLS_DHE_RSA_WITH_AES_256_CBC_SHA: '0x0039',
    TLS_ECDHE_ECDSA_WITH_AES_128_CBC_SHA256: '0xC023',
    TLS_ECDHE_RSA_WITH_AES_128_CBC_SHA256: '0xC027',
    TLS_ECDHE_ECDSA_WITH_AES_128_CBC_SHA: '0xC009',
    TLS_ECDHE_RSA_WITH_AES_128_CBC_SHA: '0xC013',
    TLS_DHE_RSA_WITH_AES_128_CBC_SHA256: '0x0067',
    TLS_DHE_RSA_WITH_AES_128_CBC_SHA: '0x0033',
    TLS_RSA_WITH_AES_256_GCM_SHA384: '0x009D',
    TLS_RSA_WITH_AES_128_GCM_SHA256: '0x009C',
    TLS_RSA_WITH_AES_256_CBC_SHA256: '0x003D',
    TLS_RSA_WITH_AES_128_CBC_SHA256: '0x003C',
    TLS_RSA_WITH_AES_256_CBC_SHA: '0x0035',
    TLS_RSA_WITH_AES_128_CBC_SHA: '0x002F',
    TLS_AES_128_CCM_8_SHA256: '0x1305',
    TLS_AES_128_CCM_SHA256: '0x1304',
} as const;

const TLS_HEX_CODES = Object.values(TLS_CIPHER_SUITES) as [string, ...string[]];

// Country code: ISO 3166-1 alpha-2 (lowercase). 
export const COUNTRY_CODES = [
    'ad', 'ae', 'af', 'ag', 'ai', 'al', 'am', 'ao', 'aq', 'ar', 'as', 'at', 'au', 'aw', 'ax', 'az',
    'ba', 'bb', 'bd', 'be', 'bf', 'bg', 'bh', 'bi', 'bj', 'bl', 'bm', 'bn', 'bo', 'bq', 'br', 'bs', 'bt', 'bv', 'bw', 'by', 'bz',
    'ca', 'cc', 'cd', 'cf', 'cg', 'ch', 'ci', 'ck', 'cl', 'cm', 'cn', 'co', 'cr', 'cu', 'cv', 'cx', 'cy', 'cz',
    'de', 'dj', 'dk', 'dm', 'do', 'dz', 'ec', 'ee', 'eg', 'eh', 'er', 'es', 'et', 'fi', 'fj', 'fk', 'fm', 'fo', 'fr',
    'ga', 'gb', 'gd', 'ge', 'gf', 'gg', 'gh', 'gi', 'gl', 'gm', 'gn', 'gp', 'gq', 'gr', 'gs', 'gt', 'gu', 'gw', 'gy',
    'hk', 'hm', 'hn', 'hr', 'ht', 'hu', 'id', 'ie', 'il', 'im', 'in', 'io', 'iq', 'ir', 'is', 'it', 'je', 'jm', 'jo', 'jp',
    'ke', 'kg', 'kh', 'ki', 'km', 'kn', 'kp', 'kr', 'kw', 'ky', 'kz', 'la', 'lb', 'lc', 'li', 'lk', 'lr', 'ls', 'lt', 'lu', 'lv', 'ly',
    'ma', 'mc', 'md', 'me', 'mf', 'mg', 'mh', 'mk', 'ml', 'mm', 'mn', 'mo', 'mp', 'mq', 'mr', 'ms', 'mt', 'mu', 'mv', 'mw', 'mx', 'my', 'mz',
    'na', 'nc', 'ne', 'nf', 'ng', 'ni', 'nl', 'no', 'np', 'nr', 'nu', 'nz', 'om', 'pa', 'pe', 'pf', 'pg', 'ph', 'pk', 'pl', 'pm', 'pn', 'pr', 'ps', 'pt', 'pw', 'py',
    'qa', 're', 'ro', 'rs', 'ru', 'rw', 'sa', 'sb', 'sc', 'sd', 'se', 'sg', 'sh', 'si', 'sj', 'sk', 'sl', 'sm', 'sn', 'so', 'sr', 'ss', 'st', 'sv', 'sy', 'sz',
    'tc', 'td', 'tf', 'tg', 'th', 'tj', 'tk', 'tl', 'tm', 'tn', 'to', 'tr', 'tt', 'tv', 'tw', 'tz', 'ua', 'ug', 'um', 'us', 'uy', 'uz',
    'va', 'vc', 've', 'vg', 'vi', 'vn', 'vu', 'wf', 'ws', 'ye', 'yt', 'za', 'zm', 'zw'
] as const;
const countryCodeSchema = z.enum(COUNTRY_CODES);

// WebGL config when webgl=2: unmasked_vendor and unmasked_renderer required; webgpu optional (V2.6.8.1+)
const webglConfigSchema = z.object({
    unmasked_vendor: z.string().describe('WebGL vendor string, e.g. "Google Inc.". Required when webgl=2, cannot be empty.'),
    unmasked_renderer: z.string().describe('WebGL renderer string, e.g. "ANGLE (Intel(R) HD Graphics 620 Direct3D11 vs_5_0 ps_5_0)". Required when webgl=2, cannot be empty.'),
    webgpu: z.object({
        webgpu_switch: z.enum(['0', '1', '2']).describe('0: Disabled, 1: WebGL based matching, 2: Real')
    }).optional().describe('WebGPU setting (V2.6.8.1+)')
}).describe('Custom WebGL metadata when webgl=2. See AdsPower fingerprint_config webgl_config.');

// MAC address config (V4.3.9+)
const macAddressConfigSchema = z.object({
    model: z.enum(['0', '1', '2']).describe('0: use current computer MAC, 1: match appropriate value, 2: custom (address required)'),
    address: z.string().optional().describe('Custom MAC address when model=2, e.g. "E4-02-9B-3B-E9-27"')
}).describe('MAC address: model 0/1/2, address when model=2.');

// Media devices count when media_devices=2 (V2.6.4.2+)
const DEVICE_COUNT_VALUES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
const mediaDevicesNumSchema = z.object({
    audioinput_num: z.enum(DEVICE_COUNT_VALUES).describe('Number of microphones, 1-9'),
    videoinput_num: z.enum(DEVICE_COUNT_VALUES).describe('Number of cameras, 1-9'),
    audiooutput_num: z.enum(DEVICE_COUNT_VALUES).describe('Number of speakers, 1-9')
}).describe('Device counts when media_devices=2: audioinput_num, videoinput_num, audiooutput_num each 1-9.');

const platformAccountSchema = z.object({
    domain_name: z.string().min(1).describe('Platform domain name, eg: facebook.com'),
    login_user: z.string().min(1).describe('Platform login user, e.g. shop username or login email'),
    password: z.string().min(1).optional().describe('Optional platform account password'),
    fakey: z.string().min(1).optional().describe('2FA key for online 2FA code generators'),
}).strict().optional().describe('Structured platform account metadata keyed by Postman field name platform_account.');

const nonEmptyStringArraySchema = z.array(z.string()).nonempty();

// Fingerprint Config Schema
const fingerprintConfigSchema = z.object({
    automatic_timezone: z.enum(['0', '1']).optional().describe('Auto timezone by IP: 0 custom, 1 (default) by IP'),
    timezone: z.string().optional().describe('Timezone when automatic_timezone=0, e.g. Asia/Shanghai'),
    location_switch: z.enum(['0', '1']).optional().describe('1: Generate location based on IP (default); 0: Specify location'),
    longitude: z.number().min(-180).max(180).optional().describe('Custom longitude when location_switch=0, -180 to 180, up to 6 decimals'),
    latitude: z.number().min(-90).max(90).optional().describe('Custom latitude when location_switch=0, -90 to 90, up to 6 decimals'),
    accuracy: z.number().int().min(10).max(5000).optional().describe('Location accuracy in meters when location_switch=0, 10-5000, default 1000'),
    location: z.enum(['ask', 'allow', 'block']).optional().describe('When the website requests to obtain your current location, the support: ask (default), allow, block; ask: ask (default), the same as the prompt of ordinary browsers; allow: always allow the website to get the location; block: always block the website from getting the location.'),
    language_switch: z.enum(['0', '1']).optional().describe('Language by IP country: 0 custom, 1 (default) by IP'),
    language: z.array(z.string()).optional().describe('Custom languages when language_switch=0, e.g. ["en-US", "zh-CN"]'),
    page_language_switch: z.enum(['0', '1']).optional().describe('Match UI language to language: 0 off, 1 (default) on; Chrome 109+ Win / 119+ macOS, v2.6.72+'),
    page_language: z.string().optional().describe('Page language when page_language_switch=0, e.g. en-US'),
    ua: z.string().optional().describe('Custom User-Agent string; when set, takes precedence over random_ua (random_ua is not sent). Omit for random UA.'),
    screen_resolution: z.union([
        z.enum(['none', 'random']),
        z.string().regex(/^\d+_\d+$/, 'Custom resolution format: width_height e.g. 1024_600')
    ]).optional().describe('Screen resolution: none (default), random, or width_height e.g. 1024_600'),
    fonts: z.array(z.string()).optional().describe('Font list e.g. ["Arial", "Times New Roman"] or ["all"]'),
    canvas: z.enum(['0', '1']).optional().describe('Canvas fingerprint: 0 computer default, 1 (default) add noise'),
    webgl: z.enum(['0', '2', '3']).optional().describe('WebGL metadata: 0 computer default, 2 custom (use webgl_config), 3 random'),
    webgl_image: z.enum(['0', '1']).optional().describe('WebGL image fingerprint: 0 default, 1 (default) add noise'),
    webgl_config: webglConfigSchema.optional().describe('Custom WebGL metadata when webgl=2. Must include unmasked_vendor and unmasked_renderer (non-empty). webgpu.webgpu_switch: 0 Disabled, 1 WebGL based, 2 Real. V2.6.8.1+'),
    flash: z.enum(['block', 'allow']).optional().describe('Flash: block (default) or allow'),
    webrtc: z.enum(['disabled', 'forward', 'proxy', 'local', 'disableUDP']).optional().describe('WebRTC: forward: forward, use proxy IP to cover real IP, used in proxy scene, more secure (need to upgrade to V2.6.8.6 or later version); proxy: replace, use proxy IP to cover real IP, used in proxy scene; local: real, the website will get the real IP; disabled: disabled (default), the website will not get the IP; disableUDP: disable UDP, disable non-proxy UDP traffic (only supported by Chrome kernel).'),
    audio: z.enum(['0', '1']).optional().describe('Audio fingerprint: 0 close, 1 (default) add noise'),
    do_not_track: z.enum(['default', 'true', 'false']).optional().describe('Do Not Track: default, true (open), false (close)'),
    hardware_concurrency: z.enum(['default', '2', '4', '6', '8', '16', '32']).optional().describe('CPU cores: default(follow computer actual CPU cores), 2, 4 (default if omitted), 6, 8, 16; omit to follow current computer'),
    device_memory: z.enum(['default', '2', '4', '6', '8']).optional().describe('Device memory (GB): default(follow computer actual device memory), 2, 4, 6, 8 (default if omitted); omit to follow current computer'),
    scan_port_type: z.enum(['0', '1']).optional().describe('Port scan protection: 0 close, 1 (default) enable'),
    allow_scan_ports: z.array(z.string()).optional().describe('Ports allowed when scan_port_type=1, e.g. ["4000","4001"]. Empty to not pass.'),
    media_devices: z.enum(['0', '1', '2']).optional().describe('Media devices: 0 off (use computer default), 1 noise (count follows local), 2 noise (use media_devices_num). V2.6.4.2+'),
    media_devices_num: mediaDevicesNumSchema.optional().describe('When media_devices=2: audioinput_num, videoinput_num, audiooutput_num each 1-9. V2.6.4.2+'),
    client_rects: z.enum(['0', '1']).optional().describe('ClientRects: 0 use computer default, 1 add noise. V3.6.2+'),
    device_name_switch: z.enum(['0', '1', '2']).optional().describe('Device name: 0 close (use computer name), 1 mask, 2 custom (use device_name). V3.6.25+'),
    device_name: z.string().optional().describe('Custom device name when device_name_switch=2. V2.4.8.1+'),
    speech_switch: z.enum(['0', '1']).optional().describe('SpeechVoices: 0 use computer default, 1 replace with value. V3.11.10+'),
    mac_address_config: macAddressConfigSchema.optional().describe('MAC address: model 0/1/2, address when model=2. V4.3.9+'),
    gpu: z.enum(['0', '1', '2']).optional().describe('GPU: 0 follow Local settings - Hardware acceleration, 1 turn on, 2 turn off'),
    browser_kernel_config: browserKernelConfigSchema.optional().default({"version": "latest","type":"chrome"}),
    random_ua: randomUaConfigSchema.optional().describe('Random UA config; ignored when ua (custom UA) is provided.'),
    tls_switch: z.enum(['0', '1']).optional().describe('TLS custom list: 0 (default) off, 1 on'),
    tls: z.string()
        .optional()
        .refine(
            (val) => !val || val.split(',').every((hex) => TLS_HEX_CODES.includes(hex.trim() as (typeof TLS_HEX_CODES)[number])),
            { message: `tls must be comma-separated hex codes from: ${TLS_HEX_CODES.join(', ')}. e.g. "0xC02C,0xC030"` }
        )
        .describe('TLS cipher list when tls_switch=1: comma-separated hex codes. Chrome kernel only.')
}).optional().superRefine((data, ctx) => {
    if (!data) return;
    if (data.browser_kernel_config?.type === 'firefox' && data.tls) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'tls is only supported for Chrome kernel', path: ['tls'] });
    }
    if (data.webgl === '2') {
        const wc = data.webgl_config;
        if (!wc || typeof wc.unmasked_vendor !== 'string' || wc.unmasked_vendor.trim() === '') {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'When webgl=2, webgl_config.unmasked_vendor is required and cannot be empty', path: ['webgl_config', 'unmasked_vendor'] });
        }
        if (!wc || typeof wc.unmasked_renderer !== 'string' || wc.unmasked_renderer.trim() === '') {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'When webgl=2, webgl_config.unmasked_renderer is required and cannot be empty', path: ['webgl_config', 'unmasked_renderer'] });
        }
    }
}).describe('Fingerprint config (fingerprint_config). All fields optional. See AdsPower Local API fingerprint_config.');

const createProxyItemSchema = z.object({
    type: z.enum(['http', 'https', 'ssh', 'socks5']).describe('Proxy type, support: http/https/ssh/socks5'),
    host: z.string().describe('Proxy host, support: ipV4, ipV6, eg: 192.168.0.1'),
    port: z.string().describe('Port, range: 0-65536, eg: 8000'),
    user: z.string().optional().describe('Proxy username, eg: user12345678'),
    password: z.string().optional().describe('Proxy password, eg: password'),
    proxy_url: z.string().optional().describe('URL used to refresh the proxy, eg: https://www.baidu.com/'),
    remark: z.string().optional().describe('Remark/description for the proxy'),
    ipchecker: z.enum(['ip2location', 'ipapi', 'ipfoxy']).optional().describe('IP checker.')
}).strict();

const browserOpenModeSchema = z.enum(['local', 'cloud']).optional().describe(
    'Defaults to local. Set cloud on every cloud operation. Requires a compatible client.'
);
const singleProfileIdentifier = z.string().regex(/^[^,]*$/, 'Specify a single profile').optional();

function hasValidCloudIdentifiers(data: { open_mode?: string; profile_id?: string; profile_no?: string }) {
    if (data.open_mode !== 'cloud') return true;
    return [data.profile_id, data.profile_no].every(value =>
        value === undefined || value === '' || value.split(',').every(item => item.trim().length > 0)
    );
}

export const schemas = {
    createBrowserSchema: z.object({
        group_id: z.string()
            .regex(/^\d+$/, "Group ID must be a numeric string")
            .describe('The group id of the browser, must be a numeric string (e.g., "123"). You can use the get-group-list tool to get the group list or create a new group, use 0 for Ungrouped'),
        username: z.string().optional().describe('Platform account username'),
        password: z.string().optional().describe('Platform account password'),
        cookie: z.string().optional().describe('Cookie data in JSON array string or Netscape format, eg: \'[{"domain":".baidu.com","expirationDate":1724188800,"name":"BAIDUID","value":"xxxxxxxxxx"}]\''),
        fakey: z.string().optional().describe('2FA key for online 2FA code generators'),
        name: z.string().max(100).optional().describe('Profile name, max 100 characters'),
        platform: z.string().optional().describe('Platform domain, eg: facebook.com, The platform account is only applicable to single account platform settings. If you need to configure multiple account platforms, please use platform_account instead.'),
        remark: z.string().optional().describe('Remarks to describe the profile. Maximum 1500 characters.'),
        user_proxy_config: userProxyConfigSchema.default({ proxy_soft: 'no_proxy' }).describe('Proxy configuration. If proxyid is provided, proxyid takes priority and this field is ignored. Defaults to no_proxy when neither proxyid nor a custom proxy is needed.'),
        proxyid: z.string().optional().describe(' Already added proxy (proxy ID). user_proxy_config and proxyid cannot be empty at the same time. Takes priority over user_proxy_config when provided.'),
        repeat_config: z.enum(['0', '2', '3', '4']).optional().describe('Account deduplication settings (0, 2, 3, or 4), 0: allow duplicate (default), 2: deduplicate by account and password, 3: deduplicate by cookie, 4: deduplicate by c_user (c_user is Facebook\'s unique identifier)'),
        ignore_cookie_error: z.enum(['0', '1']).optional().describe('Handle cookie verification failures: 0 (default) return data as-is, 1 filter out incorrectly formatted cookies'),
        tabs: z.array(z.string()).optional().describe('URLs to open on startup, eg: ["https://www.google.com"]'),
        ip: z.string().optional().describe('IP address'),
        country: countryCodeSchema.optional().describe('Country/Region, ISO 3166-1 alpha-2 (lowercase). eg: "cn", "us"'),
        region: z.string().optional().describe('Region'),
        city: z.string().optional().describe('City'),
        ipchecker: z.enum(['ip2location', 'ipapi', 'ipfoxy']).optional().describe('IP query channel'),
        category_id: z.string().optional().describe('The category id of the browser, you can use the get-application-list tool to get the application list'),
        profile_tag_ids: z.array(z.string()).max(30).optional()
            .describe('Tag IDs to assign to the profile, max 30 tags per profile. Example: ["tag1","tag2"]'),
        fingerprint_config: fingerprintConfigSchema.optional().default({ browser_kernel_config: { version: 'latest', type: 'chrome' } }),
        random_fingerprint: z.enum(['0', '1']).optional().describe('Random fingerprint: "0" disabled (API default), "1" enabled. Top-level profile parameter.'),
        platform_account: platformAccountSchema,
    }).strict(),

    updateBrowserSchema: z.object({
        platform: z.string().optional().describe('The platform of the browser, eg: facebook.com'),
        tabs: z.array(z.string()).optional().describe('The tabs of the browser, eg: ["https://www.google.com"]'),
        cookie: z.string().optional().describe('Cookie data in JSON array string or Netscape format, eg: \'[{"domain":".baidu.com","expirationDate":1724188800,"name":"BAIDUID","value":"xxxxxxxxxx"}]\''),
        username: z.string().optional().describe('The username of the browser, eg: "user"'),
        password: z.string().optional().describe('The password of the browser, eg: "password"'),
        fakey: z.string().optional().describe('Enter the 2FA-key'),
        ignore_cookie_error: z.enum(['0', '1']).optional().describe('Specifies how to handle the case when cookie validation fails.'),
        group_id: z.string().optional().describe('The group id of the browser, must be a numeric string (e.g., "123"). You can use the get-group-list tool to get the group list or create a new group'),
        name: z.string().max(100).optional().describe('The Profile name of the browser, eg: "My Browser"'),
        remark: z.string().max(1500).optional().describe('Profile remarks, maximum 1500 characters'),
        country: countryCodeSchema.optional().describe('The country of the browser, ISO 3166-1 alpha-2 (lowercase). eg: "cn", "us"'),
        region: z.string().optional().describe('The region of the browser'),
        city: z.string().optional().describe('The city of the browser'),
        ipchecker: z.enum(['ip2location', 'ipapi', 'ipfoxy']).optional().describe('IP query channel'),
        ip: z.string().optional().describe('The IP of the browser'),
        category_id: z.string().optional().describe('The category id of the browser, you can use the get-application-list tool to get the application list'),
        user_proxy_config: userProxyConfigSchema.optional(),
        proxyid: z.string().optional().describe('Proxy ID'),
        fingerprint_config: fingerprintConfigSchema.optional(),
        random_fingerprint: z.enum(['0', '1']).optional().describe('Random fingerprint: "0" disabled (API default), "1" enabled. Top-level profile parameter.'),
        launch_args: z.string().optional().describe('Browser startup parameters'),
        profile_tag_ids: z.array(z.string()).max(30).optional()
            .describe('Tag IDs to set on the profile, max 30 tags per profile. Example: ["tag1","tag2"]'),
        tags_update_type: z.enum(['1', '2']).optional()
            .describe('How to apply profile_tag_ids: "1" (default) replace all existing tags; "2" append tags (truncated to 30 total if exceeded)'),
        profile_id: z.string().describe('The profile id of the browser to update, it is required when you want to update the browser'),
        platform_account: platformAccountSchema,
    }).strict(),

    openBrowserSchema: z.object({
        profile_no: singleProfileIdentifier.describe(
            'Profile serial number (environment number). At least one of profile_id or profile_no is required; if both are provided, profile_id takes priority (AdsPower API). '
        ),
        profile_id: singleProfileIdentifier.describe(
            'Unique profile ID generated after creating a profile; identifies which browser to open. At least one of profile_id or profile_no is required; if both are provided, profile_id takes priority (AdsPower API). '
        ),
        open_mode: browserOpenModeSchema,
        ip_tab: z.enum(['0', '1']).optional().describe('The ip tab of the browser, 0 is not use ip tab, 1 is use ip tab, default is 0'),
        launch_args: z.union([z.string(), z.array(z.string())]).optional().describe('The launch args of the browser, use chrome launch args, eg: ["--window-position=400,0","--blink-settings=imagesEnabled=false", "--disable-notifications"]'),
        headless: z.enum(['0', '1']).optional().describe(
            'Headless: "0" visible window, "1" headless. If omitted, the local runtime may auto-set "1" when no graphical session is detected (Linux without DISPLAY/WAYLAND, or CI). Explicit "0"/"1" is always sent as-is.'
        ),
        last_opened_tabs: z.enum(['0', '1']).optional().describe('Whether to restore the last opened tabs.'),
        proxy_detection: z.enum(['0', '1']).optional().describe('Whether to enable proxy detection.'),
        password_filling: z.enum(['0', '1']).optional().describe('Whether to enable password auto-filling.'),
        password_saving: z.enum(['0', '1']).optional().describe('Whether to enable password saving.'),
        delete_cache: z.enum(['0', '1']).optional().describe('The clear cache after closing of the browser, 0 is not clear cache after closing, 1 is clear cache after closing, default is 0'),
        cdp_mask: z.enum(['0', '1']).optional().describe('The cdp mask of the browser, 0 is not use cdp mask, 1 is use cdp mask, default is 0'),
        device_scale: z.string().optional().describe('Device scale factor passed to browser-profile/start.'),
    }).strict().refine(data => data.profile_id || data.profile_no, {
        message: "Either profile_id or profile_no must be provided"
    }).refine(hasValidCloudIdentifiers, 'Cloud profile identifiers cannot contain only whitespace'),

    closeBrowserSchema: z.object({
        profile_id: singleProfileIdentifier.describe('The profile id of the browser to stop, either profile_id or profile_no must be provided'),
        profile_no: singleProfileIdentifier.describe('The profile number of the browser to stop, priority will be given to profile_id when profile_id is filled'),
        open_mode: browserOpenModeSchema,
    }).strict().refine(data => data.profile_id || data.profile_no, {
        message: "Either profile_id or profile_no must be provided"
    }).refine(hasValidCloudIdentifiers, 'Cloud profile identifiers cannot contain only whitespace'),

    deleteBrowserSchema: z.object({
        profile_id: z.array(z.string()).describe('The profile ids of the browsers to delete, it is required when you want to delete the browser')
    }).strict(),

    getRecycleBinListSchema: z.object({
        page: z.number().int().min(1).optional().describe('Page number. Omit to use the Local API backend default. Only profiles deleted in the last 30 days and visible to the caller are returned.'),
        limit: z.number().int().min(1).max(100).optional().describe('Profiles per page, range 1-100. Omit to use the Local API backend default.'),
    }).strict(),

    restoreRecycleBinSchema: z.object({
        profile_id: nonEmptyStringArraySchema.optional().describe('Array of one or more profile IDs in the recycle bin. Either profile_id or profile_no is required. If both are provided, profile_id takes priority.'),
        profile_no: z.array(z.string().regex(/^\d+$/, 'Profile number must be a numeric string')).min(1).optional().describe('Array of one or more profile serial numbers in the recycle bin. Either profile_id or profile_no is required. If both are provided, profile_id takes priority.'),
        group_id: z.string().regex(/^\d+$/, 'Group ID must be a numeric string').describe('Target group ID after restore. Use get-group-list to find a group the caller can use. "0" is ungrouped.'),
    }).strict().refine(data => data.profile_id || data.profile_no, {
        message: 'Either profile_id or profile_no must be provided'
    }),

    getBrowserListSchema: z.object({
        group_id: z.string()
            .regex(/^\d+$/, "Group ID must be a numeric string")
            .optional()
            .describe('Query by group ID; searches all groups if empty'),
        limit: z.number().min(1).max(200).optional().describe('Profiles per page, range 1 ~ 200. If omitted the CLI sends limit=200; the Local API itself defaults to only 1, so always rely on this CLI default or pass an explicit value'),
        page: z.number().min(1).optional().describe('Page number for results. If omitted the CLI sends page=1'),
        profile_id: nonEmptyStringArraySchema.optional().describe('Query by profile ID. Example: ["h1yynkm","h1yynks"]'),
        profile_no: nonEmptyStringArraySchema.optional().describe('Query by profile number. Example: ["123","124"]'),
        sort_type: z.enum(['profile_no', 'last_open_time', 'created_time']).optional()
            .describe('Sort results by: profile_no, last_open_time, or created_time'),
        sort_order: z.enum(['asc', 'desc']).optional()
            .describe('Sort order: "asc" (ascending) or "desc" (descending)'),
        tag_ids: nonEmptyStringArraySchema.optional()
            .describe('Tag IDs to filter profiles by tags. Example: ["tag1","tag2"]'),
        tags_filter: z.enum(['include', 'exclude']).optional()
            .describe('Tag matching mode: "include" (default) matches profiles with any of the tags, "exclude" matches profiles without the tags'),
        name: z.string().optional()
            .describe('Profile name keyword to search for'),
        name_filter: z.enum(['include', 'exclude']).optional()
            .describe('Name matching mode: "include" (default) matches profiles containing the name keyword, "exclude" matches profiles not containing the name keyword')
    }).strict(),

    getOpenedBrowserSchema: z.object({
        type: z.enum(['local', 'cloud', 'all']).optional().describe(
            'Defaults to local. Use cloud for cloud sessions or all for both locations. Cloud and all require a compatible client.'
        ),
    }).strict(),

    moveBrowserSchema: z.object({
        group_id: z.string()
            .regex(/^\d+$/, "Group ID must be a numeric string")
            .describe('The target group id, must be a numeric string (e.g., "123"). You can use the get-group-list tool to get the group list'),
        user_ids: z.array(z.string()).describe('The browser Profile ids to move')
    }).strict(),

    getProfileCookiesSchema: z.object({
        profile_id: z.string().optional().describe('The profile id, either profile_id or profile_no must be provided'),
        profile_no: z.string().optional().describe('The profile number, priority will be given to profile_id when profile_id is filled')
    }).strict().refine(data => data.profile_id || data.profile_no, {
        message: "Either profile_id or profile_no must be provided"
    }),

    getProfileUaSchema: z.object({
        profile_id: nonEmptyStringArraySchema.optional().describe('The profile id array, either profile_id or profile_no must be provided'),
        profile_no: nonEmptyStringArraySchema.optional().describe('The profile number array, priority will be given to profile_id when profile_id is filled')
    }).strict().refine(data => (data.profile_id && data.profile_id.length > 0) || (data.profile_no && data.profile_no.length > 0), {
        message: "Either profile_id or profile_no must be provided with at least one element"
    }),

    closeAllProfilesSchema: z.object({}).strict(),

    newFingerprintSchema: z.object({
        profile_id: nonEmptyStringArraySchema.optional().describe('The profile id array, either profile_id or profile_no must be provided'),
        profile_no: nonEmptyStringArraySchema.optional().describe('The profile number array, priority will be given to profile_id when profile_id is filled')
    }).strict().refine(data => (data.profile_id && data.profile_id.length > 0) || (data.profile_no && data.profile_no.length > 0), {
        message: "Either profile_id or profile_no must be provided with at least one element"
    }),

    deleteCacheV2Schema: z.object({
        profile_id: z.array(z.string()).describe('The profile ids array, it is required'),
        type: z.array(z.enum(['local_storage', 'indexeddb', 'extension_cache', 'cookie', 'history', 'image_file'])).describe('Types of cache to clear, it is required')
    }).strict(),

    shareProfileSchema: z.object({
        profile_id: z.array(z.string()).describe('The profile ids array, it is required'),
        receiver: z.string().describe('Receiver\'s account email or phone number (no area code), it is required'),
        share_type: z.number().int().optional().describe('Share type: 1 for email (default), 2 for phone number'),
        content: z.array(z.enum(['name', 'proxy', 'remark', 'tabs'])).optional().describe('Shared content')
    }).strict(),

    createGroupSchema: z.object({
        group_name: z.string().describe('The name of the group to create'),
        remark: z.string().optional().describe('The remark of the group')
    }).strict(),

    updateGroupSchema: z.object({
        group_id: z.string()
            .regex(/^\d+$/, "Group ID must be a numeric string")
            .describe('The id of the group to update, must be a numeric string (e.g., "123"). You can use the get-group-list tool to get the group list'),
        group_name: z.string().describe('The new name of the group'),
        remark: z.string().nullable().optional().describe('The new remark of the group')
    }).strict(),

    getGroupListSchema: z.object({
        group_name: z.string().optional().describe('The name of the group to search, use like to search'),
        page_size: z.number().optional().describe('The size of the page, max is 100, default is 10'),
        page: z.number().optional().describe('The page of the group, default is 1')
    }).strict(),

    createMemberSchema: z.object({
        user_group_id: z.string().max(50).describe('Member group / role id. Use get-member-group-list to obtain it'),
        name: z.string().max(50).optional().describe('Member display name, max 50 characters'),
        email: z.string().max(70).describe('Member email, max 70 characters'),
        password: z.string().min(8).max(50).describe('Login password in plaintext, 8 to 50 characters. The Local API hashes it before storing'),
        identity: z.union([z.literal(2), z.literal(3), z.literal(4)]).describe('Role type: 2 admin, 3 manager, 4 staff'),
        manager: z.string().max(15).optional().describe('Direct manager user_id. Optional even when identity is 4 (staff); omit for no manager. Only staff may send this field'),
        member: z.array(z.string()).max(300).optional().describe('Direct subordinate user_id list, max 300. Only for identity 3 (manager). Do not send for admin (2); the Local API will reject it'),
        authorized_group: z.array(z.string()).max(1500).optional().describe('Authorized browser group ids, max 1500. Empty array means no groups'),
        profile_limit: z.number().optional().describe('Profile quota for this member'),
        remark: z.string().max(100).optional().describe('Remark, max 100 characters')
    }).strict(),

    updateMemberSchema: z.object({
        user_id: z.string().max(50).describe('Member user_id to update'),
        user_group_id: z.string().max(50).optional().describe('Member group / role id'),
        name: z.string().max(50).optional().describe('Member display name, max 50 characters. Empty string clears the name. Omit to keep unchanged'),
        email: z.string().max(70).optional().describe('Member email, max 70 characters. Omit to keep unchanged. Do not send empty string; it will fail validation'),
        identity: z.union([z.literal(2), z.literal(3), z.literal(4)]).optional().describe('Role type: 2 admin, 3 manager, 4 staff. Omit to keep unchanged. Do not send empty; it will fail validation'),
        manager: z.string().max(15).optional().describe('Direct manager user_id. Empty string clears the manager. Omit to keep unchanged. Only staff may send this field'),
        member: z.array(z.string()).max(300).optional().describe('Direct subordinate user_id list, max 300. Only for identity 3 (manager). Empty array clears subordinates. Do not send for admin (2)'),
        authorized_group: z.array(z.string()).max(1500).optional().describe('Authorized browser group ids, max 1500. Omit to keep current groups. Empty array plus group_update_type 1 (default) replaces/clears; 2 appends/keeps'),
        group_update_type: z.union([z.literal(1), z.literal(2)]).optional().describe('How authorized_group is applied: 1 replace (default), 2 append'),
        profile_limit: z.number().optional().describe('Profile quota for this member'),
        remark: z.string().max(100).optional().describe('Remark, max 100 characters. Empty string clears the remark. Omit to keep unchanged')
    }).strict(),

    resetMemberPasswordSchema: z.object({
        user_id: z.string().max(50).describe('Member user_id whose password will be reset'),
        unbind_phone: z.union([z.literal(0), z.literal(1)]).optional().describe('Whether to unbind the member phone: 1 unbind, 0 keep. Default 0')
    }).strict(),

    deleteMemberSchema: z.object({
        user_id: z.string().max(50).describe('Member user_id to permanently delete. Hard delete, not recoverable, does not go to recycle bin')
    }).strict(),

    getMemberListSchema: z.object({
        user_group_id: z.string().max(50).optional().describe('Filter by member group / role id'),
        user_id: z.array(z.string()).max(50).optional().describe('Filter by member user_id list, max 50. Example: ["1001","1002"]'),
        email: z.array(z.string()).max(50).optional().describe('Filter by member email list, max 50. Example: ["a@b.com"]'),
        page: z.number().int().min(1).max(20000).optional().describe('Page number, default 1, max 20000'),
        limit: z.number().int().min(1).max(200).optional().describe('Page size, default 50, max 200. Omitting limit returns 50 rows')
    }).strict(),

    getMemberGroupListSchema: z.object({
        page: z.number().int().min(1).max(20000).optional().describe('Page number, default 1, max 20000'),
        limit: z.number().int().min(1).max(200).optional().describe('Page size, default 50, max 200. Omitting limit returns 50 rows')
    }).strict(),

    getApplicationListSchema: z.object({
        category_id: z.string().optional().describe('Extension category_id'),
        page: z.number().optional().describe('Page number, default 1'),
        limit: z.number().min(1).max(100).optional().describe('Default 1, how many values are returned per page, range 1 to 100')
    }).strict(),

    getBrowserActiveSchema: z.object({
        profile_id: z.string().optional().describe('The profile id, either profile_id or profile_no must be provided. Cloud queries also accept comma-separated IDs.'),
        profile_no: z.string().optional().describe('The profile number, priority will be given to profile_id when profile_id is filled. Cloud queries also accept comma-separated numbers.'),
        open_mode: browserOpenModeSchema,
    }).strict().refine(data => data.profile_id || data.profile_no, {
        message: "Either profile_id or profile_no must be provided"
    }).refine(data => {
        if (data.open_mode === 'cloud') return hasValidCloudIdentifiers(data);
        return ![data.profile_id, data.profile_no].some(value => value?.includes(','));
    }, {
        message: 'Use one profile locally or comma-separated, non-empty identifiers in cloud mode'
    }),

    getCloudActiveSchema: z.object({
        user_ids: z.string().describe('Profile IDs string to check (split by comma, max 100 per request). Unique profile ID, generated after creating the profile.')
    }).refine(data => data.user_ids.split(',').length <= 100, {
        message: "The number of profile ids is too many, the maximum is 100"
    }),

    createProxySchema: z.array(createProxyItemSchema).describe('Top-level array of proxy configurations to create'),

    createProxyMcpSchema: z.object({
        proxies: z.array(createProxyItemSchema).describe('Compatibility wrapper for MCP create-proxy input. Core and CLI accept a top-level array.')
    }).strict(),

    updateProxySchema: z.object({
        proxy_id: z.string().describe('The unique id after the proxy is added'),
        type: z.enum(['http', 'https', 'ssh', 'socks5']).optional().describe('Proxy type, support: http/https/ssh/socks5'),
        host: z.string().optional().describe('Proxy host, support: ipV4, ipV6, eg: 192.168.0.1'),
        port: z.string().optional().describe('Port, range: 0-65536, eg: 8000'),
        user: z.string().optional().describe('Proxy username, eg: user12345678'),
        password: z.string().optional().describe('Proxy password, eg: password'),
        proxy_url: z.string().optional().describe('URL used to refresh the proxy, eg: https://www.baidu.com/'),
        remark: z.string().optional().describe('Remark/description for the proxy'),
        ipchecker: z.enum(['ip2location', 'ipapi', 'ipfoxy']).optional().describe('IP checker.')
    }).strict(),

    getDynamicProxyTrafficSchema: z.object({
        start_date: z.iso.date().optional().describe('Query start date in YYYY-MM-DD format. Defaults to the first day of the current month in the Local API when omitted'),
        end_date: z.iso.date().optional().describe('Query end date in YYYY-MM-DD format. Defaults to the current date in the Local API when omitted')
    }).strict(),

    getProxyListSchema: z.object({
        limit: z.number().optional().describe('Profiles per page. Number of proxies returned per page, range 1 ~ 200, default is 50'),
        page: z.number().optional().describe('Page number for results, default is 1'),
        proxy_id: nonEmptyStringArraySchema.optional().describe('Query by proxy ID. Single request can pass up to 100 proxy IDs. Example: ["proxy1","proxy2"]')
    }).strict(),

    deleteProxySchema: z.object({
        proxy_id: z.array(z.string()).describe('The proxy ids of the proxies to delete, it is required when you want to delete the proxy. The maximum is 100. ')
    }).strict(),

    getTagListSchema: z.object({
        ids: z.array(z.string()).optional().describe('Tag IDs to query, max 100 per request. Example: ["tag1","tag2"]'),
        limit: z.number().optional().describe('Number of tags returned per page, range 1 ~ 200, default is 50'),
        page: z.number().optional().describe('Page number for results, default is 1')
    }).strict(),

    createTagSchema: z.object({
        tags: z.array(z.object({
            name: z.string().max(50).describe('Tag name, max 50 characters'),
            color: z.enum(['darkBlue', 'blue', 'purple', 'red', 'yellow', 'orange', 'green', 'lightGreen']).optional()
                .describe('Tag color, default is darkBlue')
        }).strict()).describe('Array of tags to create')
    }).strict(),

    updateTagSchema: z.object({
        tags: z.array(z.object({
            id: z.string().describe('Tag ID to update'),
            name: z.string().max(50).optional().describe('Tag name, max 50 characters'),
            color: z.enum(['darkBlue', 'blue', 'purple', 'red', 'yellow', 'orange', 'green', 'lightGreen']).optional()
                .describe('Tag color')
        }).strict()).describe('Array of tags to update')
    }).strict(),

    deleteTagSchema: z.object({
        ids: z.array(z.string()).describe('Tag IDs to delete')
    }).strict(),

    downloadKernelSchema: z.object({
        kernel_type: z.enum(['Chrome', 'Firefox']).describe('Browser kernel type'),
        kernel_version: z.string().describe('Browser kernel version, e.g. 141')
    }).strict(),

    getKernelListSchema: z.object({
        kernel_type: z.enum(['Chrome', 'Firefox']).optional().describe('Browser kernel type; omit to return all supported kernels')
    }).strict(),

    updatePatchSchema: z.object({
        version_type: z.enum(['stable', 'beta']).optional().describe('Patch version type to update, default stable')
    }).strict(),

    emptySchema: z.object({}).strict(),

    createAutomationSchema: z.object({
        userId: z.string().optional().describe('The browser id of the browser to connect'),
        serialNumber: z.string().optional().describe('The serial number of the browser to connect'),
        wsUrl: z.string().describe('The ws url of the browser, get from the open-browser tool content `ws.puppeteer`')
    }).strict(),

    navigateSchema: z.object({
        url: z.string().describe('The url to navigate to')
    }).strict(),

    screenshotSchema: z.object({
        savePath: z.string().optional().describe('The path to save the screenshot'),
        isFullPage: z.boolean().optional().describe('The is full page of the screenshot')
    }).strict(),

    clickElementSchema: z.object({
        selector: z.string().describe('The selector of the element to click, find from the page source code')
    }).strict(),

    fillInputSchema: z.object({
        selector: z.string().describe('The selector of the input to fill, find from the page source code'),
        text: z.string().describe('The text to fill in the input')
    }).strict(),

    selectOptionSchema: z.object({
        selector: z.string().describe('The selector of the option to select, find from the page source code'),
        value: z.string().describe('The value of the option to select')
    }).strict(),

    hoverElementSchema: z.object({
        selector: z.string().describe('The selector of the element to hover, find from the page source code')
    }).strict(),

    scrollElementSchema: z.object({
        selector: z.string().describe('The selector of the element to scroll, find from the page source code')
    }).strict(),

    pressKeySchema: z.object({
        key: z.string().describe('The key to press, eg: "Enter"'),
        selector: z.string().optional().describe('The selector of the element to press the key, find from the page source code')
    }).strict(),

    evaluateScriptSchema: z.object({
        script: z.string().describe('The script to evaluate, eg: "document.querySelector(\'#username\').value = \'test\'"')
    }).strict(),

    dragElementSchema: z.object({
        selector: z.string().describe('The selector of the element to drag, find from the page source code'),
        targetSelector: z.string().describe('The selector of the element to drag to, find from the page source code'),
    }).strict(),

    iframeClickElementSchema: z.object({
        selector: z.string().describe('The selector of the element to click, find from the page source code'),
        iframeSelector: z.string().describe('The selector of the iframe to click, find from the page source code')
    }).strict(),
};
