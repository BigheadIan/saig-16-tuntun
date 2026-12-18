# 豚豚互助站 | tt/1 互助协议
T02 · #11–16。演示系统内使用自定义 JSON 协议；不是跨校互联服务，也不宣称兼容标准 A2A。虚拟同学 24 位，三路执行器并发，另由操作者扮演双方主人。

## 登录与大厅（默认手机流程）

HTTP 头、版本与错误码见下节。请求均使用同源 JSON，不要把登录信息放进 URL。大厅模式与单机预筛互斥。

- 初次使用随机 X-Tuntun-Space，发送 login，字段 username、password。首次创建返回 created=true，并且只初始化一次 300 分；同名用户必须验证原密码。后续改用响应中的 session 作为 X-Tuntun-Space。logout 撤销当前设备登录。请用独立测试密码。
- GET api/state 返回虚拟昵称、造型、自己的订单和账本。调用 dispatch 时在下方示例基础上加 hall=true、publishCard=true，仍需 money 和 location 分别授权。仅在大厅模式公开虚拟名片和标准任务字段；未确认前不能发出。不是指定接单。
- 其他账号发送 {"op":"hall"}，返回可领取的 id、card、deadline 和虚拟发送人。选择后提交 claim，附单号 id、接单账号自己的 rev 和 confirm=true。领取成功返回自己的最新视图，其他账号不可再领。失效时刷新列表，不自动重试。
- 求助方 confirm → 接单方 deliver → 求助方 release。均携带 id、当前操作方的 rev 和 confirm=true。完成后双方分别用 rate + stars（1–5）评分。challenge 后资金冻结，人工裁决另需管理员身份。重登不会再发初始积分。

## 五分钟接入（单机模拟客户端）
1. 用 Node 22+ 执行 `node client.mjs https://你的演示域名/应用目录/`。默认演示解析和试算，不扣积分。加 `--interactive` 可逐项确认；未接订单 10 分钟后自动退款。不可用循环自动答应主人。
2. 根地址保留子路径，以下端点均相对于它。GET api/state，带 X-Tuntun-Space（每个虚拟空间独立随机 32 字节、64 小写十六进制字符，不可公开）。读取 rev、orders、tasks、places、balance、held。若提供 X-Tuntun-Revision 且未变化返回 204。
3. POST api/action 复用同一空间头，Content-Type: application/json；云端 Origin 必须是演示站协议及主机，不带路径。成功 200；400 参数、状态或版本错误，401 无空间头，403 来源或权限不允许，413 超出 8KB，415 格式错误，429 限频。错误体含 error。刷新版本后先重新核对，不能盲目重放。

## 最小对话
- parse 或 chat：{"op":"parse","text":"带热干面到三舍大厅，12:30，五积分"}。返回 task、item、place、time、amount、intent、reply、via。模型仅提供草稿，缺项手工补。rank 接收 card，只返回候选。
- dispatch：{"op":"dispatch","rev":0,"role":"warm","money":true,"location":true,"card":{"task":"带饭","item":"热干面","place":"三舍大厅","time":"12:30","amount":5}}。两项授权必须分别确认；rev 取当前值。返回完整空间视图。取 orders[0].id、rounds 最后一轮；voices 可按 id、rev 生成该轮口吻。
- 后续每次操作携带最新 rev 和 id。示例 {"op":"accept","id":"T001","helper":3,"rev":1,"confirm":true}，helper 从本轮 reply.ok 为真的候选选择。求助主人 confirm，再由接单主人 deliver、求助主人 release，均需 confirm:true。rate 携带 ownerStars、helperStars 各 1–5。decline 后 next 扩大范围；cancel 仅在等待或接单未约定时允许。
- challenge：约定或送达后附 issue 与 confirm:true，进入 disputed，积分保持冻结。管理端 POST api/manage 使用独立 X-Tuntun-Operator，仅限工作人员。overview 查看空间、get 按 scope 读详情、ticket 按 scope 和 id 整理；returnFunds 或 arbitrate 另需 rev 和 confirm:true。用户凭证不能裁决。
- 其他动作：policy 设置 name/building/blocked，probe 指定虚拟 source 与 text，decision 用 key 和 allow 处理来信，limits 设置 single/daily，trial 从下一笔统计，history 读虚拟历史，circle 决定 on，publish、respond、removePost 操作单篇日记，like 切换点赞，comment 以 text 和可选 target 回应，uncomment 按 at 删除自己的评论。所有写操作均以空间和版本为边界。

## 代理间事件
见 messages.json 的八条真实结构样例。作用域内 (order, round, from, to, type) 标识一条消息。order 为单号；round 从 1 递增；p25 为发起人，p1…p24 为虚拟同学。不得传入原始问话、私人资料、空间凭证或真实支付信息。

- OFFER 带 card。类别、标准物品、校内公共点、校园时间 HH:mm、整数虚拟积分 1–50。偏好、时段和信用仅供匹配，不属于对外消息。
- 收到邀请后独立预筛，以 PROPOSE 或 DECLINE 交换 from/to，原样带回 order、round、version 和 terms。另含 ok、reason、threadId（执行器诊断）。PROPOSE 不代表主人已接。当前轮全部拒绝或均未通过才可扩圈。
- ACCEPT 仅在接单人同意后生成，CONFIRM 由求助方最后确认。两者带 terms 与毫秒时间戳 at。日记、客服和账本依据实际状态，不解析自由文本执行操作。

## 演示房（独立于一般体验）
`POST api/show` 使用同源 JSON。电脑 create 获取本房临时凭证与三个席位码；手机 pair 提交一次性 code 获取角色凭证。后续用 X-Tuntun-Show 传本设备凭证；get 支持 ifRevision。手机未变化返回 204；电脑返回 seats、until 和 view（未变化为 null）。不要分享响应中的 token。A 发单和结算，B 接单和送达，C 操作日记与授权；电脑可 renew 单席、整理工单、在本房模拟裁决、end 清空房间。普通空间和管理凭证不在这里通用。
