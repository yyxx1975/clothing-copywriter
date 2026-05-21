# 外网穿透配置（Cloudflare Tunnel）

让门店通过外网访问家里电脑的服务，不需要公网IP。

## 前提条件
- 一个 Cloudflare 账号（免费）
- 一个域名（托管在 Cloudflare）
- 家里电脑 24 小时开机

## 安装 cloudflared

### Windows
```bash
# 下载 cloudflared
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe -o cloudflared.exe

# 放到 PATH 目录下（比如 C:\Windows\System32\）
# 或者放在 M:\cloudflared\ 目录下
```

### 验证安装
```bash
cloudflared --version
```

## 登录 Cloudflare
```bash
cloudflared tunnel login
```
会自动打开浏览器，选你的域名授权即可。

## 创建隧道
```bash
cloudflared tunnel create clothing-copywriter
```
会在 `~/.cloudflared/` 下生成一个凭证文件（.json）。

## 配置 DNS
```bash
cloudflared tunnel route dns clothing-copywriter shop.你的域名.com
```

## 创建配置文件
在 `M:\cloudflared\config.yml`：
```yaml
tunnel: clothing-copywriter
credentials-file: C:\Users\逸尘\.cloudflared\凭证文件.json

ingress:
  - hostname: shop.你的域名.com
    service: http://localhost:9527
  - service: http_status:404
```

## 启动隧道
```bash
cloudflared tunnel run clothing-copywriter
```

### 设置为开机自启（服务模式）
```bash
cloudflared service install
```

## 验证

1. 启动后端：`python M:\clothing-copywriter\backend\main.py`
2. 启动隧道：`cloudflared tunnel run clothing-copywriter`
3. 手机浏览器打开 `https://shop.你的域名.com`
4. 看到启动页 → 大功告成

## 注意
- 隧道建立后，外网访问走 Cloudflare 节点，家里不需要公网 IP
- 域名解析在 Cloudflare 侧，不需要在运营商备案
- 免费版 Cloudflare 够用，没有流量限制
- 建议在 `.env` 中设置门店密码，防止被乱用
