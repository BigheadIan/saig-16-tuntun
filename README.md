# 豚豚互助站 · T02

> “谁能在 12:30 前帮我带一份热干面到三舍大厅？我愿意出 5 积分。”

豚豚把这句话整理成任务卡，再去问顺路同学的豚豚。**发单、接单、约定见面和确认收货，都由同学本人决定。**

[本地运行](#run-local) · [第 11 题验收](DEMO.md#q11) · [三端抢单](DEMO.md#race) · [客服回放](PROTOCOL.md#trace) · [接入示例](PROTOCOL.md#example) · [模型使用与占比](#models)

**按题查看说明**　[11 校园互助](DEMO.md#q11) · [12 授权](PRODUCT.md#q12) · [13 积分与争议](PRODUCT.md#q13) · [14 信用](PRODUCT.md#q14) · [15 匹配](PRODUCT.md#q15) · [16 日记](PRODUCT.md#q16)

## 一碗热干面的互助过程

从左到右：在校园地图看附近的豚豚，核对食堂到三舍大厅的任务卡，确认发布后冻结 5 积分并开始匹配。

<p align="center">
  <a href="docs/screenshots/nearby.png"><img src="docs/screenshots/nearby.png" width="31%" alt="互助首页：地图只显示附近豚豚的造型，不显示昵称"></a>
  <a href="docs/screenshots/task.png"><img src="docs/screenshots/task.png" width="31%" alt="任务卡：食堂取餐，12:30 送到三舍大厅，确认后冻结 5 积分"></a>
  <a href="docs/screenshots/matching.png"><img src="docs/screenshots/matching.png" width="31%" alt="匹配进度：首轮已邀请三位同学，等待本人接单"></a>
</p>

### 第一轮为什么只问三位？

为避免全校群发，系统按步行距离、空闲时段、接单偏好和信用等条件排序，每轮最多邀请三位。这一单有位同学的忙碌时段与交接时间冲突，豚豚自动婉拒，立即递补下一位。客服可以在地图上回放每封邀请，点开右侧的「原数据 JSON」查看[脱敏请求与响应](PROTOCOL.md#trace)。

<p align="center">
  <a href="docs/screenshots/campus.png"><img src="docs/screenshots/campus.png" width="100%" alt="客服校园地图：首轮发给三只豚豚的信件、候补顺序和各项得分"></a>
</p>

### 收到热干面之后

接单人可选择分享取货进度，必须先上传本单交付照才能标记送达。求助人确认收到后，平台才把 5 积分转给接单人。双方按守约、沟通、守时互评，豚豚再把两轮邀请和交接经过写成日记。分享图只带心情和插画。

<p align="center">
  <a href="docs/screenshots/handoff.png"><img src="docs/screenshots/handoff.png" width="31%" alt="求助人查看接单人主动分享的行程：正前往食堂取餐"></a>
  <a href="docs/screenshots/rating.png"><img src="docs/screenshots/rating.png" width="31%" alt="守约 5 星、沟通 4 星、守时 3 星，按 40%、30%、30% 加权为 4.1 星"></a>
  <a href="docs/screenshots/diary.png"><img src="docs/screenshots/diary.png" width="31%" alt="豚豚日记：两轮共询问四位同学，回看经过或分享日记图"></a>
</p>

<details>
<summary>查看自动婉拒记录、私信拦截和结算流水（3 张）</summary>

忙碌的同学能查到自己的婉拒记录，婉拒不扣信用。私信里索要课表会被拦截。求助人的账本则能核对同一笔 5 积分的冻结和放款，结算后剩余 295 积分。

<p align="center">
  <a href="docs/screenshots/decline.png"><img src="docs/screenshots/decline.png" width="31%" alt="仅本人可见的自动婉拒记录，包含时间冲突原因和回复原文"></a>
  <a href="docs/screenshots/privacy.png"><img src="docs/screenshots/privacy.png" width="31%" alt="豚豚可以代收问候，但索要私人课表的消息被拦截"></a>
  <a href="docs/screenshots/ledger.png"><img src="docs/screenshots/ledger.png" width="31%" alt="求助人流水：初始 300 积分，结算 5 积分后可用 295、冻结 0"></a>
</p>

</details>

## 遇到争议，找人工客服

另一笔订单中，用户反馈物品不符。客服可在同一个工作台接收文字消息、接听站内语音，并从介入工单进入原单查看证据。**结束通话不会自动放款或退款**，客服核实后须填写处理依据。

<p align="center">
  <a href="docs/screenshots/support.png"><img src="docs/screenshots/support.png" width="100%" alt="客服工作台：左侧是介入工单和语音来电，右侧是人工会话与接听按钮"></a>
</p>

<details>
<summary>接单提醒、亮暗主题与刷分复核</summary>

接单方不必一直停在「我要接单」。轮到自己时，前台会出现提醒；在工作单上核对后由本人确认接单。订单新消息也可从浮动豚豚的未读数字进入。用户端和客服后台均可切换亮色、暗色。

<p align="center">
  <img src="docs/screenshots/invite.png" width="30%" alt="亮色首页：豚豚提醒有新的热干面求助">
  <img src="docs/screenshots/offer.png" width="30%" alt="点开邀请，核对取送路线、时间与积分">
  <img src="docs/screenshots/night.png" width="30%" alt="暗色首页和夜间校园地图">
</p>

客服在「刷分预警」展开交易记录，能逐笔核对发单人、接单人、评价方向、积分与结算时间。点击「查看原单」可复核详情。识别规则也在同一页。

![同向重复预警及三笔关联交易](docs/screenshots/review.png)

</details>

以上均为虚构同学、模拟校园位置和虚拟积分。点击截图可查看原图。

<a name="models"></a>

## 模型使用与占比

| 使用场景 | 模型 | 外部文本模型请求占比 |
| --- | --- | ---: |
| 求助理解、豚豚对话与性格文案、客服争议摘要 | `qwen3.8-flash` | 100% |

占比按[当前服务端配置](intelligence.cjs)计算，所有外部文本模型请求都指向同一模型，不代表所有操作都调用 AI。A2A 匹配排序、忙碌时段婉拒、权限校验和积分结算由程序规则处理。模型不替用户确认，也不裁决争议。

## 开发与核验

- [产品规格 · 第 11–16 题](PRODUCT.md) · [多账号演示步骤](DEMO.md#race)
- [A2A 协议与接口](PROTOCOL.md#example) · [客户端示例](a2a-client.mjs) · [消息样本](messages.json)
- [担保结算状态图](SETTLEMENT.md) · [信用计算与异常复核](CREDIT.md)
- [豚豚助手、人工客服与 22 个常见问题](HELP.md#faq) · [知识库规则](knowledge.cjs)

<a name="run-local"></a>

## 本地运行
需要 Node.js 24，项目的运行依赖已随仓库提供。默认只监听本机回环地址。

```sh
git clone https://github.com/BigheadIan/saig-16-tuntun.git
cd saig-16-tuntun
node scripts/judge-setup.cjs
npm start
```

- 第一次执行初始化脚本会生成专用客服账号和随机密码，仅显示一次。保存后无需再执行。不要上传 runtime 文件夹。
- 会员使用 http://127.0.0.1:46116/judge/ ，首次输入自选的虚构账号和非空密码即注册。三端抢单另开三个独立接单窗口，演示忙碌递补再加一位。客服打开 http://127.0.0.1:46116/judge/manage ，输入初始化脚本给出的账号和密码。
- 本地生成的账号与比赛环境分开。根路径与 /judge/ 使用不同账本、成员、客服凭证及消息记录。会员主动开启测试授权后，客服可模拟进入该账号，操作会保存。不要填入真实学生资料。
- 验证：`sh scripts/verify.sh`。如已安装 Chrome 和 Playwright，可用 `node scripts/round-review.cjs` 在临时数据库演练，脚本不连接外部测试账号。模型密钥不随源码提供，无密钥时可通过本地规则提取任务卡、筛选、核对进度、生成日记和结算。
- 只使用模拟位置、虚构同学和不可提现的虚拟积分。服务端不含真实支付。此仓库不含云端配置、数据库、账号密码或私有部署地址。

### 素材范围
代码公开供赛事核验。豚豚形象和美术仅用于本次参赛作品，公开代码不授予形象或素材的独立商用权。第三方依赖声明见 [vendor](vendor/)。
