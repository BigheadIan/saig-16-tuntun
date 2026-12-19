# 豚豚互助接口

## A2A 协商

实现 [A2A 1.0](https://a2a-protocol.org/latest/specification/) 的 JSON-RPC 同步消息子集。三个站内执行器通过 HTTP 交换条件，外部客户端可就合成同学询价。尚不提供跨平台身份互认、代接单、流式任务或资金接口。

- 在应用根路径下 GET `.well-known/agent-card.json`，读取 `supportedInterfaces` 中的 JSONRPC / 1.0 地址，不要丢掉应用路径。
- POST `a2a/v1`，使用 `A2A-Version: 1.0` 和 `Content-Type: application/json`。方法 `SendMessage`，消息的 `parts[0].data` 是 OFFER，candidate 为 1 到 24 的 AI 同学编号。每条请求、消息均需新标识。
- 回复为 `result.message`，携带相同 contextId、独立 messageId 与 PROPOSE 或 DECLINE。收到 PROPOSE 只代表条件符合，不占单、不冻结积分。内部 tt/1 仅用于关联轮次与订单。站内还支持 DIALOG，两个执行器通过关联的 contextId 顺序交换消息；对外只开放合成条件 OFFER。
- 用 Node 22+ 执行 `node a2a-client.mjs https://你的域名/应用子路径/`。示例验证同源发现、请求 ID、会话、消息角色与业务回复，不需要会员或客服凭证。参见 [消息样本](messages.json)。

<a name="example"></a>

### 对外联调：最小请求

把下列内容作为 JSON 请求体发送至发现的 URL。以 [完整请求和返回](messages.json) 或 [可运行客户端](a2a-client.mjs) 为准。只使用合成数据。替换应用根地址，保留结尾路径；禁止把会员会话、客服凭证放进请求。

```json
{
  "jsonrpc": "2.0", "id": "rpc-001", "method": "SendMessage",
  "params": {"message": {
    "messageId": "msg-001", "contextId": "ctx-001", "role": "ROLE_USER",
    "parts": [{"mediaType": "application/json", "data": {
      "type": "OFFER", "candidate": 1,
      "card": {"task": "带饭", "item": "热干面", "time": "12:30", "place": "三舍大厅", "amount": 5}
    }}]
  }}
}
```

- `candidate` 是 1–24 的整数，不接受会员号。任务、可选物品与交接点限[校园枚举](campus-values.json)，时间为 24 小时制 HH:mm，金额为 1–50 的整数积分。公开试询只检查条件，不计算实人距离。
- 校验响应的 `id`、`result.message.contextId` 与请求一致，消息角色为 `ROLE_AGENT`；读取 `result.message.parts[0].data` 的 `type`、`ok` 和 `reason`。业务拒绝是成功的协议回复，例如 `DECLINE` / `false`；不是网络异常。不要把返回的文案当作授权。
- HTTP 200 也可能带 `error`：-32700 JSON 错误、-32600 请求错误、-32601 方法不支持、-32602 消息或卡片无效、-32009 版本错误。超过 8 KiB 返回 413，限频返回 429。超时不推定接单，先核实上下文。

<a name="trace"></a>

### 站内实况：为什么找这三位？

1. 主人核对任务卡、地点和积分后发单。服务端筛除自己、屏蔽关系、关闭接单和超过两分钟不活跃的同学，按[排序规则](PRODUCT.md#q15)择优。每轮向至多三只豚豚并行发 OFFER，不把整份候选名单放进消息。
2. 站内消息以 `order`、`round`、`from`、`to` 关联。执行器只拿到是否冲突等筛选信号，不收到完整课表。回复核对订单、轮次、上下文和来源。DECLINE 只通知平台递补，原接收人可以在「自动回复」查看回执。PROPOSE 等本人确认；未答复不等于拒绝。
3. `claim` 成功才锁单，求助方 `confirm` 才形成约定。后续 `deliver` 须先完成本单交付照上传，不是放款；`release` 需本人确认收到，争议转人工。这些是应用操作，不是公开 JSON-RPC 方法。
4. DIALOG 只在站内使用。hello 是获授权的两只豚豚互聊，handoff 是订单进度核对，两个回合共用上下文。proxy 为收件人自选的单次代聊，使用性格和话题类别，不接收私信原文，也不触发下一轮自动回复。

客服在「校园地图」看蓝色发信、绿色待本人确认、橙色婉拒和紫色交接核对。在「最近 10 单」选择订单，查看本单的当前状态和交互日志（LOG）。点「回放本单」播放交互过程，展开「原数据 JSON」核对脱敏的 A2A 请求与响应；订单动作与协议消息分开标注。日志剔除内部筛选画像、私聊正文与风格字段；私聊不标出两端身份和位置。回放不会重新发邀请。旧单不补造协议包。外部试询不会进入校园派单流。

## 手机应用

相对应用根路径。使用同源请求和 `X-Tuntun-Client: app`。初次生成 32 字节随机数的 64 位小写十六进制表示作为 `X-Tuntun-Space`。POST `api/action` 发送 JSON，字段 op 指定操作。会话令牌不能写入 URL、日志或截图。

- login：username、password。新账号初始化一次；成功后用返回的 session 替换空间头。logout 撤销当前设备会话。
- GET `api/state` 返回本人资料、订单和账本。带 `X-Tuntun-Revision` 且版本未变化时返回 204。
- parse、chat：text 与 role，可选当前订单 id。生成草稿，不改变订单、积分或授权。
- dispatch：核对后提交 card（task、item、pickup 取货点、place 送货点、time、amount）、rev 和四项布尔值 hall、publishCard、money、location。默认不代替用户同意。hall 查询当前账号可接的列表；claim 需提交 id、自己最新的 rev 及 confirm=true。
- 订单操作携带 id、rev、confirm=true。求助方 confirm → 接单人 attach 交付照 → 接单人 deliver → 求助方 release → 双方分别 rate（dimensions：[守约, 沟通, 守时]，每项整数 1–5，旧版 stars 兼容）。可在交接期间 arrive、note（text）。接单人经同意后上传 JPEG 的 Base64 分片 chunk，首片 index=0，后续携带返回的 key，最后 attach 提交 key。photo 仅当事人与授权客服可读。聊天图片使用 picture=true 分片并以 picture 完成，读取时必须同时提供 id 与对应的 image。orderTalk 发起订单内进度核对，不改变交付或资金状态。
- challenge 后暂停结算；cancel 仅用于仍可取消的求助。资金状态变化、双方账本和评价基于同一单号。版本冲突时刷新后重新核对，不自动重放。
- moveStop 只允许双方确认约定后的接单人调用。带 id、当前 rev、confirm=true、shareStop=true 和 stop（先 pickup 后 dropoff）。服务端按已确认任务卡取点，原子更新双方进度、时间和接单人的模拟位置。抵达记录本人回报，不触发交付或放款。没有取货点的历史订单沿用 arrive。
- saveProfile.showOnMap 默认 false，独立于 hideNick。客服 support 返回完整校园布局和成员的模拟位置，普通会员没有该接口权限。
- nearby 仅登录后可用。mode 为 ask 或 take，ask 可带 task、place。返回本人 location、排序原点 origin、校园节点和路径、wanted、最多十个仅含造型、校内地点及步行米数的 markers。地图不是订单授权，接单仍核查 hall 权限。hall 携带 withReplies=true 时 offers 含 distance（米）和 preferred。
- settings 的 location 为校内地点，areas（交接点）、likes（擅长任务）、requests（求助偏好）为可多选的数组，空数组不限。兼容旧版单选值及已存记录。saveProfile 的 hideNick 默认 false；隐藏后，外部展示在读取时统一替换，历史互动同步，用户本人不改名。
- settings 的 busy 为每日忙碌时段数组，如 [["12:15","12:45"]]。省略时保留，[] 清空。trust.prefs.busy 仅本人可读。站内 OFFER 只传冲突与否，DECLINE 不占名额，平台保存本人的回执后向其他候选人递补。
- hall 默认仍返回可接订单数组；withReplies=true 返回 offers 与最新的 latest 回执；repliesOnly=true 分页返回本人自动回复 entries 和 more，以末条 seq 作为下一页 before。每单每位收件人最多一条。自动回复不进入普通私信或订单聊天。
- trust、settings：个人信用、排行榜与接单偏好。stream、sharing、sendPost、heart、say、unsay、erasePost、mute：好友动态和分享授权。统一时间线传 unified=true，sendPost 只有同时显式传 open=true 和 confirm=true 才全站可见。
- profile / saveProfile：本人资料及公开白名单。design：生成可编辑的风格建议，不直接保存。visit、inbox、thread、direct、duet：访问名片、收件箱、对话、私信、经确认的双代理互聊。duet 需对方开放，confirm=true；私信不属于客服可查的订单聊天。
- 非授权拒绝、状态冲突、超额时不改变余额。400 参数或状态错误，401 缺少身份，403 来源或权限不符，413 超过 8 KiB，415 格式错误，429 限频。

- saveProfile：`chatMode` 默认 `manual`；选 `proxy` 才对新私信自动回一条带标记的消息。关闭 `dm` 停止收信；`agents` 单独控制别人能否发起互聊。mute 接收 number 与 on；屏蔽双向生效。

## 客服

trace 仅限客服。默认返回最近 100 个事件，可用 ref 筛单、after 取增量、before 看更早事件、seq 查看一条脱敏报文。近十笔展示总数、已接数与已接单平均轮次；未接单不能视为达标。

独立员工凭证访问 `api/manage`。support 和 get 查看订单、成员与日志，photo 查看交付照，ticket 整理争议。核实后提交理由与当前版本，选择 returnFunds 或 arbitrate。riskResolve 人工复核预警；policySave 修改检查阈值。会员身份不能调用上述管理操作。

客服的 simulate 只接受已明确授权的测试会员，须再次确认。独立窗口持有短期凭证，不写入浏览器持久存储，不能恢复或复制账号。endSimulation 结束窗口；授权人可关闭 testSeat 撤销。客服操作日志区分模拟登录、操作请求和退出。对外 A2A 接口没有这些能力。

## 站内客服（不是 A2A 对外接口）

- 会员在 api/action 用 op=chat 获取操作指引：manual 为目录、guide 为入口、draft 为任务卡、nickname 为昵称显示预选、service 为人工入口。上述响应不等于授权。发布仍走 dispatch，昵称保存仍走 saveProfile。
- 会员 op=help 只访问自身会话，不接受指定他人身份。客服在 api/manage 使用 op=helpStaff 和会话 ref。list 仅客服可用，返回会话及正在争议的订单。open、take、send、close 分别为请求接待、接入、发送、结束；read 返回最近 80 条。模拟登录不能请求人工服务。
- ring 需要本人确认和设备标识。客服 answer 后，双方以 callId、设备标识及各自身份使用 audio 交换短帧。8 kHz 单声道，16 位 PCM，每帧 200 ms。每方向最多缓存五帧，过期帧不播放。通话只在单个进程的内存中存在，hang、45 秒未接或一端约 12 秒无心跳后结束。文本和状态记录不含音频。不是端到端加密电话或公网号码服务。
- 介入工单直接引用争议订单；结束会话不会解除冻结。客服须在订单页另行裁决。详见[使用指南](HELP.md)。
