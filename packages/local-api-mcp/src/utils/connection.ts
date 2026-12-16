import { createConnection } from 'node:net';
import { isAxiosError } from 'axios';
import { PORT, RPA_PORT, applicationHandlers } from '@adspower/local-api-core';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';

const services = {
    local_api: {
        port: PORT,
        hint: '在运行 MCP 的电脑上启动并登录 AdsPower，开启 Local API，核对连接器 PORT 与客户端端口，保存并重连后调用 check-status。'
    },
    rpa_plus: {
        port: RPA_PORT,
        hint: '在运行 MCP 的电脑上启动 RPA Plus，核对连接器 RPA_PORT 与服务端口，保存并重连后用 check-status 的 diagnostics 模式复查。'
    }
};

export function connectionError(error: unknown): CallToolResult | undefined {
    if (!isAxiosError(error) || error.code !== 'ECONNREFUSED') return;
    const service = Object.entries(services).find(([, { port }]) =>
        error.config?.url?.startsWith(`http://127.0.0.1:${port}/`));
    if (!service) return;
    const [name, { port, hint }] = service;
    const detail = {
        code: error.code, service: name, port: Number(port),
        message: `127.0.0.1:${port} 拒绝连接，未取得业务数据。`, next_action: hint
    };
    return { isError: true, content: [{ type: 'text', text: JSON.stringify(detail) }] };
}

async function probe({ port, hint }: typeof services[keyof typeof services]) {
    if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
        return { tcp_reachable: false, code: 'INVALID_PORT', next_action: hint };
    }
    return new Promise<object>(resolve => {
        const socket = createConnection({ host: '127.0.0.1', port: Number(port) });
        function finish(code?: string) {
            socket.destroy();
            resolve({ port: Number(port), tcp_reachable: !code, code, next_action: code ? hint : undefined });
        }
        socket.once('connect', () => finish());
        socket.once('error', (error: NodeJS.ErrnoException) => finish(error.code ?? 'CONNECT_FAILED'));
        socket.setTimeout(2000, () => finish('ETIMEDOUT'));
    });
}

export async function checkStatus({ diagnostics }: { diagnostics?: boolean }) {
    if (!diagnostics) return applicationHandlers.checkStatus();
    const [local_api, rpa_plus] = await Promise.all([probe(services.local_api), probe(services.rpa_plus)]);
    return JSON.stringify({ mcp_server: 'running', local_api, rpa_plus });
}
