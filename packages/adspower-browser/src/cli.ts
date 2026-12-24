import {
    browserHandlers,
    groupHandlers,
    memberHandlers,
    applicationHandlers,
    proxyHandlers,
    tagHandlers,
    kernelHandlers,
    patchHandlers,
    buildCliCommandDescription
} from '@adspower/local-api-core';
import { schemas } from '@adspower/local-api-core/src/types/schemas';
import { LOCAL_API_CONTRACTS, type ContractCommand } from '@adspower/local-api-core/src/constants/localApiContracts';

import { RPA_HANDLERS } from './cliRpa';
import { formatSchemaPropertiesForHelp, type Handler, type HandlerFn } from './cliShared';

export { formatSchemaPropertiesForHelp } from './cliShared';
export type { Handler, HandlerFn } from './cliShared';

function schemaParamsDescription(schema: { toJSONSchema(): { properties?: unknown } }, type: string): string {
    let paramStr = 'view help: https://documenter.getpostman.com/view/45822952/2sB2x5JDXn\n';
    switch (type) {
        case 'open-browser':
        case 'close-browser':
        case 'get-browser-active':
            paramStr += `use cmd: "ads ${type} <profile_id>"\nor use params: "ads ${type} '{"profile_id":"..."}' "\nCloud: ads ${type} '{"profile_id":"abc123","open_mode":"cloud"}'\n`;
            break;
        case 'get-opened-browser':
            paramStr += `ads get-opened-browser  # Local by default\nads get-opened-browser '{"type":"cloud"}'\nads get-opened-browser '{"type":"all"}'\n`;
            break;
        case 'get-profile-cookies':
            paramStr += 'use cmd: "ads get-profile-cookies <profile_id>"\nor use params: "ads get-profile-cookies \'{"profile_id":"..."}\' "\n';
            break;
    }
    const _str = formatSchemaPropertiesForHelp(schema.toJSONSchema().properties);
    return paramStr + _str;
}

// Keep legacy local values intact. Reject misplaced cloud fields before the request builder drops them.
function profileArgs(
    schema: typeof schemas.openBrowserSchema | typeof schemas.closeBrowserSchema | typeof schemas.getBrowserActiveSchema,
    args: Record<string, any>
) {
    const local = args.open_mode === undefined || args.open_mode === 'local';
    const single = ![args.profile_id, args.profile_no].some(value => String(value).includes(','));
    const misplaced = Object.keys(args).some(key =>
        ['type', 'session_id', 'runtime_id'].includes(key) ||
        (key !== 'open_mode' && /^(?:open[-_\s]?)?mode$/i.test(key.trim()))
    );
    return local && single && !misplaced ? args : schema.parse(args);
}

export const STATELESS_HANDLERS: Record<string, Handler> = {
    ...RPA_HANDLERS,
    'open-browser': {
        fn: args => browserHandlers.openBrowser(profileArgs(schemas.openBrowserSchema, args)),
        description: buildCliCommandDescription(
            'open-browser',
            'Open the browser, both environment and profile mean browser'
        ),
        paramsDescription: schemaParamsDescription(schemas.openBrowserSchema, 'open-browser')
    },
    'close-browser': {
        fn: args => browserHandlers.closeBrowser(profileArgs(schemas.closeBrowserSchema, args)),
        description: buildCliCommandDescription('close-browser', 'Close the browser'),
        paramsDescription: schemaParamsDescription(schemas.closeBrowserSchema, 'close-browser')
    },
    'create-browser': {
        fn: browserHandlers.createBrowser as HandlerFn,
        description: buildCliCommandDescription('create-browser', 'Create a browser'),
        paramsDescription: schemaParamsDescription(schemas.createBrowserSchema, 'create-browser')
    },
    'update-browser': {
        fn: browserHandlers.updateBrowser as HandlerFn,
        description: buildCliCommandDescription('update-browser', 'Update the browser'),
        paramsDescription: schemaParamsDescription(schemas.updateBrowserSchema, 'update-browser')
    },
    'delete-browser': {
        fn: browserHandlers.deleteBrowser as HandlerFn,
        description: buildCliCommandDescription('delete-browser', 'Delete the browser'),
        paramsDescription: schemaParamsDescription(schemas.deleteBrowserSchema, 'delete-browser')
    },
    'get-recycle-bin-list': {
        fn: browserHandlers.getRecycleBinList as HandlerFn,
        description: buildCliCommandDescription('get-recycle-bin-list', 'List browser profiles in the recycle bin from the last 30 days'),
        paramsDescription: schemaParamsDescription(schemas.getRecycleBinListSchema, 'get-recycle-bin-list')
    },
    'restore-recycle-bin': {
        fn: browserHandlers.restoreRecycleBin as HandlerFn,
        description: buildCliCommandDescription('restore-recycle-bin', 'Restore one or more deleted browser profiles from the recycle bin into a group'),
        paramsDescription: schemaParamsDescription(schemas.restoreRecycleBinSchema, 'restore-recycle-bin')
    },
    'get-browser-list': {
        fn: browserHandlers.getBrowserList as HandlerFn,
        description: buildCliCommandDescription('get-browser-list', 'Get the list of browsers'),
        paramsDescription: schemaParamsDescription(schemas.getBrowserListSchema, 'get-browser-list')
    },
    'get-opened-browser': {
        fn: args => browserHandlers.getOpenedBrowser(schemas.getOpenedBrowserSchema.parse(args)),
        description: buildCliCommandDescription('get-opened-browser', 'Get the list of opened browsers'),
        paramsDescription: schemaParamsDescription(schemas.getOpenedBrowserSchema, 'get-opened-browser')
    },
    'move-browser': {
        fn: browserHandlers.moveBrowser as HandlerFn,
        description: buildCliCommandDescription('move-browser', 'Move browsers to a group'),
        paramsDescription: schemaParamsDescription(schemas.moveBrowserSchema, 'move-browser')
    },
    'get-profile-cookies': {
        fn: browserHandlers.getProfileCookies as HandlerFn,
        description: buildCliCommandDescription(
            'get-profile-cookies',
            'Query and return cookies of the specified profile. Only one profile can be queried per request.'
        ),
        paramsDescription: schemaParamsDescription(schemas.getProfileCookiesSchema, 'get-profile-cookies')
    },
    'get-profile-ua': {
        fn: browserHandlers.getProfileUa as HandlerFn,
        description: buildCliCommandDescription(
            'get-profile-ua',
            'Query and return the User-Agent of specified profiles. Up to 10 profiles can be queried per request.'
        ),
        paramsDescription: schemaParamsDescription(schemas.getProfileUaSchema, 'get-profile-ua')
    },
    'close-all-profiles': {
        fn: args => browserHandlers.closeAllProfiles(schemas.closeAllProfilesSchema.parse(args)),
        description: buildCliCommandDescription(
            'close-all-profiles',
            'Close all opened profiles on the current device'
        ),
        paramsDescription: schemaParamsDescription(schemas.closeAllProfilesSchema, 'close-all-profiles')
    },
    'new-fingerprint': {
        fn: browserHandlers.newFingerprint as HandlerFn,
        description: buildCliCommandDescription(
            'new-fingerprint',
            'Generate a new fingerprint for specified profiles. Up to 10 profiles are supported per request.'
        ),
        paramsDescription: schemaParamsDescription(schemas.newFingerprintSchema, 'new-fingerprint')
    },
    'delete-cache-v2': {
        fn: browserHandlers.deleteCacheV2 as HandlerFn,
        description: buildCliCommandDescription(
            'delete-cache-v2',
            'Clear local cache of specific profiles.For account security, please ensure that there are no open browsers on the device when using this interface.'
        ),
        paramsDescription: schemaParamsDescription(schemas.deleteCacheV2Schema, 'delete-cache-v2')
    },
    'share-profile': {
        fn: browserHandlers.shareProfile as HandlerFn,
        description: buildCliCommandDescription(
            'share-profile',
            'Share profiles via account email or phone number. The maximum number of profiles that can be shared at one time is 200.'
        ),
        paramsDescription: schemaParamsDescription(schemas.shareProfileSchema, 'share-profile')
    },
    'get-browser-active': {
        fn: args => browserHandlers.getBrowserActive(profileArgs(schemas.getBrowserActiveSchema, args)),
        description: buildCliCommandDescription('get-browser-active', 'Get active browser profile information'),
        paramsDescription: schemaParamsDescription(schemas.getBrowserActiveSchema, 'get-browser-active')
    },
    'get-cloud-active': {
        fn: browserHandlers.getCloudActive as HandlerFn,
        description: buildCliCommandDescription(
            'get-cloud-active',
            'Query the status of browser profiles by user_ids, up to 100 profiles per request. If the team has enabled "Multi device mode," specific statuses cannot be retrieved and the response will indicate "Profile not opened."'
        ),
        paramsDescription: schemaParamsDescription(schemas.getCloudActiveSchema, 'get-cloud-active')
    },
    'create-group': {
        fn: groupHandlers.createGroup as HandlerFn,
        description: buildCliCommandDescription('create-group', 'Create a browser group'),
        paramsDescription: schemaParamsDescription(schemas.createGroupSchema, 'create-group')
    },
    'update-group': {
        fn: groupHandlers.updateGroup as HandlerFn,
        description: buildCliCommandDescription('update-group', 'Update the browser group'),
        paramsDescription: schemaParamsDescription(schemas.updateGroupSchema, 'update-group')
    },
    'get-group-list': {
        fn: groupHandlers.getGroupList as HandlerFn,
        description: buildCliCommandDescription('get-group-list', 'Get the list of groups'),
        paramsDescription: schemaParamsDescription(schemas.getGroupListSchema, 'get-group-list')
    },
    'create-member': {
        fn: memberHandlers.createMember as HandlerFn,
        description: buildCliCommandDescription('create-member', 'Create a team member'),
        paramsDescription: schemaParamsDescription(schemas.createMemberSchema, 'create-member')
    },
    'update-member': {
        fn: memberHandlers.updateMember as HandlerFn,
        description: buildCliCommandDescription('update-member', 'Update a team member'),
        paramsDescription: schemaParamsDescription(schemas.updateMemberSchema, 'update-member')
    },
    'reset-member-password': {
        fn: memberHandlers.resetMemberPassword as HandlerFn,
        description: buildCliCommandDescription('reset-member-password', 'Reset a team member password'),
        paramsDescription: schemaParamsDescription(schemas.resetMemberPasswordSchema, 'reset-member-password')
    },
    'delete-member': {
        fn: memberHandlers.deleteMember as HandlerFn,
        description: buildCliCommandDescription('delete-member', 'Permanently delete a team member'),
        paramsDescription: schemaParamsDescription(schemas.deleteMemberSchema, 'delete-member')
    },
    'get-member-list': {
        fn: memberHandlers.getMemberList as HandlerFn,
        description: buildCliCommandDescription('get-member-list', 'Get the list of team members'),
        paramsDescription: schemaParamsDescription(schemas.getMemberListSchema, 'get-member-list')
    },
    'get-member-group-list': {
        fn: memberHandlers.getMemberGroupList as HandlerFn,
        description: buildCliCommandDescription('get-member-group-list', 'Get the list of member groups'),
        paramsDescription: schemaParamsDescription(schemas.getMemberGroupListSchema, 'get-member-group-list')
    },
    'check-status': {
        fn: applicationHandlers.checkStatus as HandlerFn,
        description: buildCliCommandDescription(
            'check-status',
            'Check the availability of the current device API interface (Connection Status)'
        ),
        paramsDescription: schemaParamsDescription(schemas.emptySchema, 'check-status')
    },
    'get-application-list': {
        fn: applicationHandlers.getApplicationList as HandlerFn,
        description: buildCliCommandDescription(
            'get-application-list',
            'Get the list of applications (categories)'
        ),
        paramsDescription: schemaParamsDescription(schemas.getApplicationListSchema, 'get-application-list')
    },
    'create-proxy': {
        fn: proxyHandlers.createProxy as HandlerFn,
        description: buildCliCommandDescription('create-proxy', 'Create the proxy'),
        paramsDescription: schemaParamsDescription(schemas.createProxySchema, 'create-proxy')
    },
    'update-proxy': {
        fn: proxyHandlers.updateProxy as HandlerFn,
        description: buildCliCommandDescription('update-proxy', 'Update the proxy'),
        paramsDescription: schemaParamsDescription(schemas.updateProxySchema, 'update-proxy')
    },
    'get-dynamic-proxy-traffic': {
        fn: proxyHandlers.getDynamicProxyTraffic as HandlerFn,
        description: buildCliCommandDescription('get-dynamic-proxy-traffic', 'Query and return dynamic proxy traffic for the current team, including available traffic, traffic package expiration dates, and daily traffic consumption for the current month or a specified date range.'),
        paramsDescription: schemaParamsDescription(schemas.getDynamicProxyTrafficSchema, 'get-dynamic-proxy-traffic')
    },
    'get-proxy-list': {
        fn: proxyHandlers.getProxyList as HandlerFn,
        description: buildCliCommandDescription('get-proxy-list', 'Get the list of proxies'),
        paramsDescription: schemaParamsDescription(schemas.getProxyListSchema, 'get-proxy-list')
    },
    'delete-proxy': {
        fn: proxyHandlers.deleteProxy as HandlerFn,
        description: buildCliCommandDescription('delete-proxy', 'Delete the proxy'),
        paramsDescription: schemaParamsDescription(schemas.deleteProxySchema, 'delete-proxy')
    },
    'get-tag-list': {
        fn: tagHandlers.getTagList as HandlerFn,
        description: buildCliCommandDescription('get-tag-list', 'Get the list of browser tags'),
        paramsDescription: schemaParamsDescription(schemas.getTagListSchema, 'get-tag-list')
    },
    'create-tag': {
        fn: tagHandlers.createTag as HandlerFn,
        description: buildCliCommandDescription('create-tag', 'Create browser tags (batch supported)'),
        paramsDescription: schemaParamsDescription(schemas.createTagSchema, 'create-tag')
    },
    'update-tag': {
        fn: tagHandlers.updateTag as HandlerFn,
        description: buildCliCommandDescription('update-tag', 'Update browser tags (batch supported)'),
        paramsDescription: schemaParamsDescription(schemas.updateTagSchema, 'update-tag')
    },
    'delete-tag': {
        fn: tagHandlers.deleteTag as HandlerFn,
        description: buildCliCommandDescription('delete-tag', 'Delete browser tags'),
        paramsDescription: schemaParamsDescription(schemas.deleteTagSchema, 'delete-tag')
    },
    'download-kernel': {
        fn: kernelHandlers.downloadKernel as HandlerFn,
        description: buildCliCommandDescription(
            'download-kernel',
            'Download or update a browser kernel version'
        ),
        paramsDescription: schemaParamsDescription(schemas.downloadKernelSchema, 'download-kernel')
    },
    'get-kernel-list': {
        fn: kernelHandlers.getKernelList as HandlerFn,
        description: buildCliCommandDescription('get-kernel-list', 'Get browser kernel list by type or all'),
        paramsDescription: schemaParamsDescription(schemas.getKernelListSchema, 'get-kernel-list')
    },
    'update-patch': {
        fn: patchHandlers.updatePatch as HandlerFn,
        description: buildCliCommandDescription('update-patch', 'Update AdsPower to latest patch version'),
        paramsDescription: schemaParamsDescription(schemas.updatePatchSchema, 'update-patch')
    },
};

// Commands that accept a single profile identifier shorthand and expand to Postman field names.
export const SINGLE_PROFILE_ID_COMMANDS: Record<string, 'profile_id' | 'profile_no'> = {
    'open-browser': 'profile_id',
    'close-browser': 'profile_id',
    'get-profile-cookies': 'profile_id',
    'get-browser-active': 'profile_id',
};
// Commands that accept one shorthand token and expand to profile_id[] or profile_no[].
export const SINGLE_PROFILE_ID_ARRAY_COMMANDS: string[] = ['get-profile-ua', 'new-fingerprint'];

type ResolveCommandArgsResult =
    | { ok: true; args: Record<string, any> }
    | { ok: false; error: string; invalidMode?: boolean };

export function resolveStatelessCommandArgs(commandName: string, params?: string): ResolveCommandArgsResult {
    let args: Record<string, any> = {};

    if (!params) {
        return { ok: true, args };
    }

    const trimmed = params.trim();

    if (trimmed.startsWith('{')) {
        try {
            args = JSON.parse(params);
            const contract = LOCAL_API_CONTRACTS[commandName as ContractCommand];
            if (args.open_mode !== undefined && contract && !contract.params.open_mode) {
                return { ok: false, error: `${commandName} does not accept open_mode`, invalidMode: true };
            }
            return { ok: true, args };
        } catch {
            return { ok: false, error: 'Invalid JSON for command args' };
        }
    }

    if (SINGLE_PROFILE_ID_COMMANDS[commandName]) {
        if (!isNaN(Number(trimmed))) {
            return { ok: true, args: { profile_no: trimmed } };
        }

        return { ok: true, args: { profile_id: trimmed } };
    }

    if (SINGLE_PROFILE_ID_ARRAY_COMMANDS.includes(commandName)) {
        if (!isNaN(Number(trimmed))) {
            return { ok: true, args: { profile_no: [trimmed] } };
        }

        return { ok: true, args: { profile_id: [trimmed] } };
    }

    try {
        args = JSON.parse(params);
        return { ok: true, args };
    } catch {
        return {
            ok: false,
            error: 'Command requires JSON args (e.g. \'{"key":"value"}\') or use a supported shorthand'
        };
    }
}

