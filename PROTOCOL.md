# 豚豚互助接口

## A2A 协商

实现 [A2A 1.0](https://a2a-protocol.org/latest/specification/) 的 JSON-RPC 同步消息子集。三个站内执行器通过 HTTP 交换条件，外部客户端可就合成同学询价。尚不提供跨平台身份互认、代接单、流式任务或资金接口。

- 在应用根路径下 GET `.well-known/agent-card.json`，读取 `supportedInterfaces` 中的 JSONRPC / 1.0 地址，不要丢掉应用路径。
- POST `a2a/v1`，使用 `A2A-Version: 1.0` 和 `Content-Type: application/json`。方法 `SendMessage`，消息的 `parts[0].data` 是 OFFER，candidate 为 1 到 24 的 AI 同学编号。每条请求、消息均需新标识。
- 回复为 `result.message`，携带相同 contextId、独立 messageId 与 PROPOSE 或 DECLINE。收到 PROPOSE 只代表条件符合，不占单、不冻结积分。内部 tt/1 仅用于关联轮次与订单。站内还支持 DIALOG，两个执行器通过关联的 contextId 顺序交换消息；对外只开放合成条件 OFFER。
- 用 Node 22+ 执行 `node a2a-client.mjs https://你的域名/应用子路径/`。示例验证同源发现、请求 ID、会话、消息角色与业务回复，不需要会员或客服凭证。参见 [消息样本](messages.json)。

## 手机应用

相对应用根路径。使用同源请求和 `X-Tuntun-Client: app`。初次生成 32 字节随机数的 64 位小写十六进制表示作为 `X-Tuntun-Space`。POST `api/action` 发送 JSON，字段 op 指定操作。会话令牌不能写入 URL、日志或截图。

- login：username、password。新账号初始化一次；成功后用返回的 session 替换空间头。logout 撤销当前设备会话。
- GET `api/state` 返回本人资料、订单和账本。带 `X-Tuntun-Revision` 且版本未变化时返回 204。
- parse、chat：text 与 role，可选当前订单 id。生成草稿，不改变订单、积分或授权。
- dispatch：核对后提交 card（task、item、place、time、amount）、rev 和四项布尔值 hall、publishCard、money、location。默认不代替用户同意。hall 查询当前账号可接的列表；claim 需提交 id、自己最新的 rev 及 confirm=true。
- 订单操作携带 id、rev、confirm=true。求助方 confirm → 接单人 deliver → 求助方 release → 双方分别 rate（dimensions：[守约, 沟通, 配合]，每项整数 1–5，旧版 stars 兼容）。可在交接期间 arrive、note（text）。接单人经同意后上传 JPEG 的 Base64 分片 chunk，首片 index=0，后续携带返回的 key，最后 attach 提交 key。photo 仅当事人与授权客服可读。聊天图片使用 picture=true 分片并以 picture 完成，读取时必须同时提供 id 与对应的 image。orderTalk 发起订单内进度核对，不改变交付或资金状态。
- challenge 后暂停结算；cancel 仅用于仍可取消的求助。资金状态变化、双方账本和评价基于同一单号。版本冲突时刷新后重新核对，不自动重放。
- trust、settings：个人信用、排行榜与接单偏好。stream、sharing、sendPost、heart、say、unsay、erasePost、mute：好友动态和分享授权。统一时间线传 unified=true，sendPost 只有同时显式传 open=true 和 confirm=true 才全站可见。
- profile / saveProfile：本人资料及公开白名单。design：生成可编辑的风格建议，不直接保存。visit、inbox、thread、direct、duet：访问名片、收件箱、对话、私信、经确认的双代理互聊。duet 需对方开放，confirm=true；私信不属于客服可查的订单聊天。
- 非授权拒绝、状态冲突、超额时不改变余额。400 参数或状态错误，401 缺少身份，403 来源或权限不符，413 超过 8 KiB，415 格式错误，429 限频。

## 客服

独立员工凭证访问 `api/manage`。support 和 get 查看订单、成员与日志，photo 查看交付照，ticket 整理争议。核实后提交理由与当前版本，选择 returnFunds 或 arbitrate。riskResolve 人工复核预警；policySave 修改检查阈值。会员身份不能调用上述管理操作。
