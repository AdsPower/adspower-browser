import * as os from "node:os";
import * as path from "node:path";
import * as fs from "node:fs";
import { ensureDirSync } from "fs-extra2";
const getHomedir = () => {
    // 默认设置为`~`，防止Linux在开机启动时Node无法获取homedir
    return (typeof os.homedir == "function" ? os.homedir() : process.env[process.platform == "win32" ? "USERPROFILE" : "HOME"]) || "~";
};

export const getPidFileDir = (create = true) => {
    const dir = path.join(getHomedir(), ".adspowerCli");
    if (create && !fs.existsSync(dir)) {
        ensureDirSync(dir);
    }
    return dir;
};

