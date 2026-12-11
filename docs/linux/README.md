# DOLIVE Linux 서버 설치와 운영 안내 (Contabo)

이 안내는 DOLIVE를 **빌려 쓰는 인터넷 서버(VPS) 한 대**에서 운영하는 방법입니다. 현재 운영 서버는 **Contabo Cloud VPS Plus 4(도쿄)**이고 서비스 주소는 `https://dolive.site/`입니다. 2026-12-02까지는 DigitalOcean Droplet에서 운영했고 지금은 쓰지 않습니다. 기능과 관리자 권한은 [첫 화면 안내](../../README.md), 집 서버와 옛 주소 정리는 [전환 기록](../2026-10-14_VPS_전환.md), DigitalOcean에서 Contabo로 옮긴 내역은 [Contabo 이전 기록](../2026-12-02_Contabo_이전.md)을 따릅니다. 아래 주소와 IP 예시는 실제 서버 값으로 바꿉니다.

서버에 접속해 명령을 입력하는 일이 조금 있습니다. 명령은 회색 상자 안의 글을 그대로 복사해 붙여 넣으면 되고, `live.example.com`, `203.0.113.10`처럼 예시로 적은 값만 본인 값으로 바꿉니다.

## 목차

- [1. 전체 구조](#1-전체-구조)
- [2. 준비할 것과 비용](#2-준비할-것과-비용)
- [3. 서버 만들기](#3-서버-만들기)
- [4. 주소(DNS) 연결](#4-주소dns-연결)
- [5. 방화벽](#5-방화벽)
- [6. 설치](#6-설치)
- [7. 윈도우 서버에서 옮겨 오기](#7-윈도우-서버에서-옮겨-오기)
- [8. 실제 접속 확인](#8-실제-접속-확인)
- [9. 마스터로 들어가기 (SSH 터널)](#9-마스터로-들어가기-ssh-터널)
- [10. 매일 운영](#10-매일-운영)
- [11. 운영진과 방송 목록](#11-운영진과-방송-목록)
- [12. 백업과 복원](#12-백업과-복원)
- [13. 새 버전으로 바꾸기](#13-새-버전으로-바꾸기)
- [14. 문제가 생겼을 때](#14-문제가-생겼을-때)
- [15. 사양과 한계](#15-사양과-한계)
- [16. 파일 위치](#16-파일-위치)
- [17. 확인한 것과 아직 확인하지 못한 것](#17-확인한-것과-아직-확인하지-못한-것)
- [18. 실제 운영 전 확인 순서](#18-실제-운영-전-확인-순서)

## 1. 전체 구조

```text
참가자 브라우저
  ├─ TCP 443  → Caddy(HTTPS) ─┬→ 127.0.0.1:3000 웹(Next.js)
  │                           └→ 127.0.0.1:7880 통화 신호(LiveKit)
  └─ TCP 7881, UDP 50000~60000 → LiveKit (소리·카메라·화면공유)

서버 안
  dolive-web      웹 화면·채팅·로그인·글 읽기 (127.0.0.1:3000, 한 프로세스)
  dolive-livekit  통화 서버 (API 127.0.0.1:7880)
  dolive-caddy    HTTPS 인증서와 바깥 접속 (443)
  dolive.target   위 셋을 함께 켜고 끄는 묶음. 서버를 켜면 자동으로 시작
```

- 세 프로그램은 systemd(리눅스가 프로그램을 켜고 지켜보는 기능)가 관리합니다. 서버를 다시 켜면 저절로 켜지고, 한 프로그램이 멈추면 5초 뒤 다시 켭니다.
- 프로그램은 로그인할 수 없는 전용 계정 `dolive`로 돌아갑니다. Caddy는 비밀 설정을 읽지 못하는 별도 임시 계정으로 돌아갑니다.
- 윈도우와 달리 **DuckDNS 주소 갱신을 하지 않습니다.** 서버의 공인 IP(인터넷 주소)는 서버가 있는 동안 바뀌지 않으므로 DNS에 한 번만 적습니다.

## 2. 준비할 것과 비용

| 준비물 | 설명 |
| :--- | :--- |
| Contabo 계정 | 결제 수단이 등록된 계정. **요금은 고른 약정 기간(1·3·6·12개월 등) 단위로 미리 냅니다.** 전원을 꺼도 요금은 나갑니다. 약정은 같은 기간으로 자동 연장되고, 해지는 약관상 만료 4주 전에 알려야 하며 현재 기간이 끝날 때 효력이 납니다. 해지하면 스냅샷이 지워집니다. 조건은 구매 화면과 약관에서 확인하세요 |
| 도메인 | 참가자가 열 주소. 현재 DOLIVE는 `dolive.site`, 아래 설치 예시는 `live.example.com` |
| 도름스 연결 | [도름스 연결 관리](https://dorms.school/connect)에 사이트를 등록하고 받은 사이트 식별값 |
| SSH 키 | 서버에 들어가는 열쇠 파일. 아래 3번에서 만들어 넣습니다. SSH는 어느 인터넷(집·핫스팟)에서든 열어 두고 이 열쇠로만 들어오게 하므로, 관리자 컴퓨터의 IP는 필요 없습니다 |

### 서버 크기

시작 사양은 **Ubuntu 24.04 LTS x64, 4 vCPU, 8GB 메모리 이상**을 권합니다. 현재 운영 서버는 Contabo **Cloud VPS Plus 4**(4 vCPU AMD EPYC, 8GB 메모리, 디스크 150GB NVMe, 도쿄)입니다. 2026-12-11에 Cloud VPS 6(Core 계열)에서 바꿨습니다([이전 기록](../2026-12-02_Contabo_이전.md#2026-12-11-cloud-vps-plus-4로-바꿈)). 글 읽기(TTS)는 서버 CPU로 목소리를 만들어 CPU를 많이 씁니다. 평소 10~20명, 최대 50명을 목표로 하지만 **50명 동시 접속은 아직 실제로 시험하지 않았습니다.** [15번](#15-사양과-한계)을 꼭 읽어 주세요.

### 데이터 전송량(트래픽) 어림 계산

Contabo 판매 화면은 전송량을 "Unlimited Traffic"(공정 사용 정책 적용)으로 적고, GB당 초과 요금 대신 너무 많이 쓰면 속도를 줄일 수 있다고 합니다. 그런데 공식 도움말끼리 내용이 다릅니다. 한 편은 기본 한도가 없다고 적고, 다른 한 편은 한 달 송출 32TB(**일본·호주는 10TB**)와 "10일 연속 평균 100Mbit/s를 넘으면 100Mbit/s로 제한"을 적습니다. Contabo 제품 문서는 "기본 한도 없음, 공정 사용 정책 적용, 사용량이 지나치게 많으면 메일로 알리고 속도를 줄일 수 있다"고 적습니다. **이 서버에 어느 쪽이 적용되는지는 미확인입니다. 구매 화면과 약관에서 확인하세요.** 아래 숫자는 **처음 정한 사용량 가정으로 계산한 어림값이며, 부하시험이나 실제 측정 결과가 아닙니다.**

- 가정: 화면공유가 **1080p30**(풀HD, 2026-10-19부터)이라 참가자 한 명이 평균 초당 **6Mbps**(메가비트)를 받음(공유 5 + 얼굴 3개 + 마이크), 방송 1회 3시간, 전체 방송 주 4~5회, 한 달은 4.345주.
- 한 명이 1시간 동안 받는 양: 6Mbps × 3,600초 ÷ 8 ≈ **2.7GB**
- 평소 10~20명: 10명·주 4회 ~ 20명·주 5회 → 한 달 약 **1.4~3.5TB**
- 최대 50명이 모든 방송에 참여: 주 4~5회 → 한 달 약 **7~8.8TB** (방송 1회 약 405GB). 일본 10TB 규칙이 적용되더라도 그 안이지만 여유가 적습니다.
- 방송 중 순간 송출은 50명이면 약 300Mbps(50 × 6Mbps)입니다. Cloud VPS Plus 4의 포트 속도는 500Mbit/s라 들어가지만, 약관상 서버별 대역폭은 보장되지 않습니다. 화면공유를 720p30으로 낮추면 한 명당 약 3Mbps(1시간 1.35GB)로 절반이 됩니다(`apps/web/app/room/share.tsx`의 `QUALITY`).
- 참고: 옛 DigitalOcean 서버에서 2026-11-17~12-02에 잰 실제 송신은 약 75GB(한 달 약 0.16TB)로, 위 가정보다 훨씬 적었습니다.
- 화질·카메라 수·화면공유 내용에 따라 크게 달라집니다. Contabo 제어판에는 전송량 그래프가 없으므로 서버 안에서 확인합니다([18번](#18-실제-운영-전-확인-순서)).

## 3. 서버 만들기

현재 운영 서버는 Contabo에서 주문했습니다. 제어판의 메뉴 이름은 바뀔 수 있으니 아래와 다르면 비슷한 항목을 고릅니다.

1. 내 컴퓨터에서 SSH 키를 만듭니다. 윈도우 PowerShell이나 macOS 터미널에서 실행합니다. 질문은 모두 Enter로 넘겨도 됩니다.

   ```text
   ssh-keygen -t ed25519
   ```

   만들어진 `id_ed25519.pub`(공개 열쇠, 남에게 보여도 됨)는 서버를 만든 뒤 4단계에서 서버에 넣습니다. 확장자가 없는 `id_ed25519`(비밀 열쇠)는 절대 남에게 보내지 않습니다.
2. Contabo에서 서버를 주문합니다.
   - 제품: **Cloud VPS**, 2번의 사양(4 vCPU·8GB 이상). 현재는 Performance 계열의 Cloud VPS Plus 4입니다. Core 계열(Cloud VPS 4~18)은 공유 CPU가 호스트에 따라 0.5초 넘게 멈추는 일이 있어 방송에 맞지 않았습니다(2026-12-08~09 측정).
   - 지역: 참가자와 가까운 곳. 현재는 **도쿄(Japan)**입니다. EU 밖 지역은 위치 요금이 더 붙을 수 있으니 주문 화면의 합계를 확인합니다.
   - 이미지: **Ubuntu 24.04**
   - 로그인: root 비밀번호를 정합니다. SSH 키는 만든 뒤 4단계에서 넣습니다. 비밀번호는 서버 밖 안전한 곳에 둡니다.
   - 자동 백업(Auto Backup)은 유료 추가 기능이며 현재는 쓰지 않습니다. 대신 [12번](#12-백업과-복원)의 백업 파일을 서버 밖에 둡니다.
3. 만든 뒤 제어판에 보이는 **IPv4 주소**를 적어 둡니다. 서버가 있는 동안 바뀌지 않는 공인 IP입니다.
   - Contabo에는 다른 서버로 옮겨 붙이는 IP(DigitalOcean의 Reserved IP 같은 것)가 없습니다. 서버를 새로 만들면 IP가 바뀌므로 DNS와 설정의 `DOLIVE_PUBLIC_IP`를 함께 고칩니다.
   - 서버에는 IPv6 주소도 있습니다. DNS에는 IPv6(AAAA)를 적지 않습니다([4번](#4-주소dns-연결)).
4. 내 컴퓨터에서 공개 열쇠를 서버에 넣습니다. root 비밀번호를 한 번 묻습니다.

   ```text
   ssh-copy-id -i ~/.ssh/id_ed25519.pub root@203.0.113.10
   ```

   윈도우처럼 `ssh-copy-id`가 없으면 비밀번호로 접속해 `id_ed25519.pub`의 내용을 서버의 `~/.ssh/authorized_keys`에 한 줄로 붙여 넣습니다. 그다음 비밀번호를 묻지 않고 들어가지는지 확인하고, 바로 [5번의 SSH는 열쇠로만 들어오게 하기](#ssh는-열쇠로만-들어오게-하기)로 비밀번호 로그인을 끕니다.

   ```text
   ssh root@203.0.113.10
   ```

   sudo(관리자 권한)를 가진 일반 계정을 만들어 써도 됩니다. 이 안내의 명령은 앞에 `sudo`가 붙어 있어 일반 계정과 root 모두에서 쓸 수 있습니다. 현재 운영 서버는 root로 들어갑니다.
5. 제어판에서 **VNC**(서버 화면을 원격으로 보는 기능)를 켜 둡니다. SSH가 막혔을 때 들어가는 길입니다. VNC를 켜면 재부팅해야 적용되므로 설치 전에 켭니다. 현재 서버는 켜져 있습니다.
6. 통화용 UDP 버퍼 설정을 만듭니다. **설치 스크립트가 만들지 않으므로** 새 서버마다 손으로 만듭니다.

   ```text
   printf 'net.core.rmem_default = 4194304\nnet.core.wmem_default = 4194304\nnet.core.rmem_max = 16777216\nnet.core.wmem_max = 16777216\nnet.core.netdev_max_backlog = 4096\n' | sudo tee /etc/sysctl.d/99-dolive-livekit.conf
   sudo sysctl --system
   ```

7. 재부팅이 필요한 일(VNC 켜기, 커널 업데이트)은 [6번](#6-설치) 설치 전에 끝냅니다.

Contabo 이미지에는 cloud-init(처음 켤 때와 부팅 때 서버를 설정하는 기능)이 들어 있습니다. 부팅 때마다 `/etc/ssh/sshd_config` 본문에 `PermitRootLogin yes`를 넣고 `/etc/hosts`를 다시 씁니다. 그래서 SSH 설정은 [5번](#ssh는-열쇠로만-들어오게-하기)의 별도 파일로 고정하고 `sshd -T`로 확인하며, `/etc/hosts`에 손으로 넣은 줄은 재부팅 때 지워질 수 있다고 봅니다. `cloud-init status`가 `error`로 나오는 것은 이 부팅 설정 때문이며 정상입니다.

**관리자 컴퓨터에서 `cntb`로 서버 상태 보기.** Contabo 공식 명령 도구 `cntb`로 제어판을 열지 않고 서버 상태와 스냅샷을 봅니다. 인증에는 Contabo 제어판에서 받는 네 값(Client ID, Client Secret, API 사용자, API 비밀번호)이 필요합니다. 앞의 세 값은 제어판 MY ACCOUNT → Access & Security의 API credentials 칸에 있습니다. API 비밀번호 칸은 따로 없고, 같은 화면 Password의 `Send link`로 받은 메일에서 정한 비밀번호를 씁니다(2026-12-02 확인: 그 전의 로그인 비밀번호로는 인증되지 않았습니다). 네 값은 관리자 컴퓨터의 `~/.cntb.yaml`에만 저장되며 저장소나 서버에 넣지 않습니다. `cntb config view`는 저장된 비밀값을 보여 줄 수 있으니 쓰지 않습니다.

```text
brew install cntb
bash ~/.agents/skills/contabo/login.sh     # 네 값을 물어 ~/.cntb.yaml 에 저장(이 관리자 컴퓨터의 도우미)
cntb get instances                   # 인증 확인과 서버 목록(인스턴스 번호 확인)
cntb get snapshots <instanceId>      # 그 서버의 스냅샷 목록
```

도우미는 입력한 비밀값을 화면과 셸 기록에 남기지 않고, 저장한 뒤 `cntb get instances`로 확인까지 합니다. 사람이 자기 터미널에서 직접 돌립니다. 도우미가 없는 컴퓨터에서는 `cntb config set-credentials --oauth2-clientid=... --oauth2-client-secret=... --oauth2-user=... --oauth2-password='...'`로 넣되, 셸 기록에 비밀값이 남지 않게 합니다. Cloud VPS 6의 스냅샷은 2개까지, 30일 보관됩니다. 서버를 만들거나 지우기, 재설치, 사양 올리기, 스냅샷 되돌리기, 방화벽 변경, 전원 끄기·다시 켜기는 비용이 생기거나 되돌리기 어려우니 먼저 확인합니다.

## 4. 주소(DNS) 연결

도메인 관리 화면(도메인을 산 곳, Cloudflare, DuckDNS 등)에서 다음처럼 적습니다. **이 단계는 사람이 직접 하며 설치 스크립트는 DNS를 바꾸지 않습니다.**

| 종류 | 이름 | 값 |
| :--- | :--- | :--- |
| A | `live` (도메인 전체가 `live.example.com`일 때) | 서버 공인 IPv4 |

- **AAAA(IPv6) 레코드는 만들지 않는 것을 권합니다.** AAAA가 다른 서버(예: 예전 집 주소)를 가리키면 인증서 발급과 일부 참가자 접속이 실패합니다. 이미 있다면 지우거나 이 서버의 IPv6로 맞춥니다. `sudo dolivectl doctor`가 확인해 줍니다. 현재 `dolive.site`는 Cloudflare에 A 레코드 하나(DNS only)만 두고 AAAA는 두지 않습니다. 서버에 IPv6가 있어 통화 서버가 IPv6 연결 후보도 알리지만, DNS에는 AAAA를 만들지 않습니다.
- Cloudflare를 쓰면 이 레코드는 **DNS only(회색 구름)**로 둡니다. 주황 구름(프록시)은 통화의 UDP·7881 연결을 통과시키지 않습니다.
- 현재 DOLIVE는 DuckDNS를 쓰지 않습니다. 옛 주소와 집 공유기 정리는 [전환 기록](../2026-10-14_VPS_전환.md)을 따릅니다. **옛 Windows 시작 명령은 DuckDNS를 집 주소로 바꾸므로 실행하지 않습니다.**
- DNS 변경이 퍼지는 데 몇 분~몇 시간 걸릴 수 있습니다. 내 컴퓨터에서 `nslookup live.example.com`의 결과가 서버 IP인지 확인합니다.

## 5. 방화벽

바깥에 여는 길은 다음뿐입니다. `sudo dolivectl firewall`로도 볼 수 있습니다.

| 종류 | 번호 | 허용할 곳 | 용도 |
| :--- | :--- | :--- | :--- |
| TCP | 22 | 모두 (**SSH 키로만** 로그인) | SSH 관리 접속 |
| TCP | 443 | 모두 | 웹·통화 신호, 인증서 받기 |
| TCP | 7881 | 모두 | 통화 (UDP가 막힌 참가자) |
| UDP | 50000~60000 | 모두 | 소리·카메라·화면공유 |

3000·7880번은 서버 안에서만 쓰므로 열지 않습니다. 80번은 필요 없습니다(인증서를 443번으로 받습니다).

### 서버 방화벽(ufw)

현재 운영 서버는 서버 안의 방화벽 **ufw**로 위 표의 네 줄만 엽니다(IPv6 규칙 포함). 2026-12-02까지 옛 DigitalOcean 서버에서 쓰던 클라우드 방화벽과 비슷한 **Contabo Firewall**이 VPS에 추가 요금 없이 들어 있습니다. 서버 밖 네트워크 단계에서 거르며, 켜는 순간 들어오는 통신을 모두 막고 허용할 것만 규칙으로 엽니다(나가는 통신은 막지 않음). 제어판·API·`cntb`로 관리합니다. DOLIVE는 이것을 쓰지 않고 ufw만 씁니다(써 본 적 없음). 둘을 함께 쓰려면 Contabo Firewall에도 위 표의 네 줄을 열어야 합니다. 설치 스크립트는 방화벽을 자동으로 켜거나 바꾸지 않습니다.

`sudo dolivectl firewall`이 보여 주는 ufw 순서 그대로, **SSH 허용을 먼저 넣고 마지막에 켭니다.**

```text
sudo ufw allow 22/tcp
sudo ufw allow 443/tcp
sudo ufw allow 7881/tcp
sudo ufw allow 50000:60000/udp
sudo ufw status
sudo ufw enable
```

- 잘못 켜서 SSH로 들어가지 못하면 제어판의 VNC로 들어가 고칩니다.
- 나가는 통신은 막지 않습니다. 프로그램·모델·인증서 받기와 도름스 확인에 필요합니다.

### SSH는 열쇠로만 들어오게 하기

관리자 컴퓨터의 공인 IP는 집 인터넷 재연결이나 휴대폰 핫스팟 사용으로 수시로 바뀝니다. 그래서 SSH를 특정 IP로 묶지 않고 어디서든 열어 두는 대신, **비밀번호로는 들어올 수 없고 3번에서 넣은 SSH 키로만** 들어오게 합니다. Contabo 서버는 root 비밀번호로 만들어지므로, 3번에서 열쇠를 넣고 열쇠로 들어가지는 것을 확인한 뒤 SSH로 접속한 상태에서 비밀번호 로그인을 끕니다.

```text
printf 'PermitRootLogin prohibit-password\nPasswordAuthentication no\nKbdInteractiveAuthentication no\n' | sudo tee /etc/ssh/sshd_config.d/10-dolive-keys-only.conf
sudo sshd -t && sudo systemctl reload ssh
```

- 지금 창은 닫지 말고, **새 창에서 `ssh root@203.0.113.10`이 되는지 먼저 확인**한 뒤 닫습니다.
- 확인은 `sudo sshd -T | grep -E '^(passwordauthentication|permitrootlogin) '`로 합니다. `no`, `without-password`가 나오면 됩니다. Contabo의 cloud-init이 부팅 때마다 `/etc/ssh/sshd_config` 본문에 `PermitRootLogin yes`를 넣지만, 이 `10-` 파일이 먼저 읽혀 이기므로 열쇠로만 들어옵니다. 본문 줄을 보고 판단하지 않습니다.
- 서버에 들어갈 수 있는 것은 등록한 SSH 키를 가진 컴퓨터뿐입니다. 다른 컴퓨터에서도 관리하려면 그 컴퓨터에서 만든 공개 열쇠(`.pub`)를 서버의 `~/.ssh/authorized_keys`에 한 줄 추가합니다. 비밀 열쇠 파일을 복사해 나눠 쓰지 않습니다.
- 집 IP가 고정이라 꼭 그 IP로만 묶고 싶다면 ufw의 22번 규칙을 그 IP만 허용하도록 바꿔도 됩니다. 이때 IP가 바뀌면 SSH가 막히므로 제어판의 **VNC**로 들어가 고칩니다.

## 6. 설치

SSH로 접속한 상태에서 실행합니다.

1. 이 안내에서 쓰는 기본 도구(`git`, 글 편집기 `nano`)를 준비합니다. Ubuntu 24.04 이미지에는 보통 이미 있고, 있으면 그대로 넘어갑니다.

   ```text
   sudo apt-get update && sudo apt-get install -y git nano
   ```

2. 코드를 받습니다. 설치 위치는 `/opt/dolive`를 권합니다. (`/home` 아래는 안 됩니다.)

   ```text
   sudo git clone https://github.com/cordmin/DOLIVE.git /opt/dolive
   ```

   Linux 구성이 아직 깃허브 main에 올라가지 않았다면 이 명령으로 받은 코드에는 `scripts/linux`가 없습니다. 그때는 아래 [깃허브에 아직 없는 코드로 설치하기](#깃허브에-아직-없는-코드로-설치하기)를 따릅니다.
3. 윈도우 서버에서 옮겨 온다면 지금 [7번](#7-윈도우-서버에서-옮겨-오기)의 파일을 먼저 올립니다. 다른 Linux 서버의 백업에서 옮긴다면 [12번의 새 서버로 옮기기](#새-서버로-옮기기)를 따릅니다.
4. 설치 스크립트를 실행합니다. 세 값을 본인 값으로 바꿉니다. 도름스 식별값을 아직 모르면 `--dorms-client-id` 부분을 빼고 나중에 넣어도 됩니다.

   ```text
   sudo /opt/dolive/scripts/linux/dolive-install.sh --domain live.example.com --public-ip 203.0.113.10 --dorms-client-id 도름스_사이트_식별값
   ```

   설치 스크립트가 하는 일:
   - Node.js 24.21.0, LiveKit 1.13.9, Caddy 2.11.7을 공식 배포처에서 받아 **체크섬(파일이 진짜인지 확인하는 값)을 대조한 뒤** `/opt/dolive/server/bin`에만 둡니다. 서버 전체에 Node.js 등을 설치하지 않습니다.
   - 글 읽기 모델(Supertonic 3, 약 400MB)을 고정된 판(revision)으로 받아 체크섬을 확인합니다. 이미 있는 파일은 다시 받지 않습니다.
   - 전용 계정 `dolive`, 설정 파일 `/etc/dolive/dolive.env`(처음 한 번만. 새 설치는 통화 서버 키 이름 `dolive`와 새 비밀값을 만들고, 옮겨 온 `apps/web/.env.local`이 있으면 그 키 이름·비밀값을 그대로 가져옴), systemd 등록, 관리 명령 `dolivectl`을 준비합니다.
   - `npm ci`(설치 부품)와 `next build`(웹 화면 만들기)를 합니다. 처음에는 5~10분 걸릴 수 있습니다.
   - 마지막에 세 프로그램을 켜고 응답을 확인합니다.
5. 설정 파일을 확인합니다. 값의 뜻은 [설정 예시](../../server/linux/dolive.env.example)에 있습니다.

   ```text
   sudo nano /etc/dolive/dolive.env
   ```

   고쳤다면 `Ctrl+O`, Enter로 저장, `Ctrl+X`로 나온 뒤 `sudo dolivectl restart`로 다시 켭니다. 설정 파일은 프로그램이 켜질 때만 읽으므로, 다시 켜야 바뀐 값이 적용됩니다.
6. [도름스 연결 관리](https://dorms.school/connect)에서 사이트를 등록하고 사이트 식별값을 받습니다. 교사 인증을 마친 도름스 계정이 필요합니다.
   - 사이트 주소에 `https://live.example.com`을 적습니다. `https://`로 시작하고 뒤에 `/`나 경로를 붙이지 않습니다. 돌아오는 주소(`https://live.example.com/api/auth/dorms/callback`)는 도름스가 자동으로 등록하므로 따로 넣지 않습니다.
   - 로그인 조건은 동호회 회원이 들어와야 하면 "누구나"를 고릅니다. DOLIVE는 이메일을 쓰지 않으므로 이메일 받기는 꺼도 됩니다.
   - 받은 식별값을 `/etc/dolive/dolive.env`의 `DORMS_CLIENT_ID`에 넣고 `sudo dolivectl restart` 합니다.
   - 사이트 카드의 "도름스로 로그인" 설치 프롬프트는 복사하지 않습니다. DOLIVE에는 로그인·도름네이션 코드가 이미 들어 있습니다.
   - 도름네이션은 돌아오는 주소를 따로 등록하지 않습니다(로그인 주소와 같은 사이트면 자동 허용). 대신 사이트 카드에서 도름네이션 설치 프롬프트를 복사하면 승인 신청이 접수되고, **도름스 관리자가 승인해야** 보내기가 작동합니다. 이때 복사한 프롬프트도 실행하지 않습니다.
   - 도름스에서 사이트 주소는 나중에 바꿀 수 없습니다. 주소(도메인)를 바꿔 옮기면 새 주소로 다시 등록하고 도름네이션 승인도 다시 받습니다. 같은 주소를 이어받는다면 새로 중복 등록하지 말고 기존 운영자와 확인합니다.

설치 스크립트는 **몇 번을 다시 실행해도 됩니다.** 이미 있는 설정 파일, 방송 목록(`rooms.txt`), 운영진(`staff.txt`), 모델 파일, 인증서는 덮어쓰지 않습니다. 이미 설정 파일이 있으면 `--domain` 등의 값은 무시합니다. 주소를 바꾸려면 설정 파일을 직접 고칩니다.

다시 켤지는 "각 프로그램이 켜질 때 읽는 파일(프로그램 판, systemd 설정, 설정 파일, 웹 화면, 모델)"이 마지막으로 정상 기동을 확인한 때와 달라졌는지로 정합니다(`/var/lib/dolive-applied`). 그래서 바뀐 것이 없으면 실행 중인 서버를 다시 켜지 않고, 설정 파일만 고쳤다면 설치 스크립트를 다시 실행해도 적용됩니다. **설치가 중간에 실패했다면 원인을 고친 뒤 같은 명령을 다시 실행하세요.** 앞선 실행에서 파일만 바뀌고 적용되지 못한 프로그램을 이번에 다시 켭니다.

### 깃허브에 아직 없는 코드로 설치하기

유지보수 담당자의 컴퓨터에만 있는 코드(아직 깃허브에 올리지 않은 수정)로 설치할 때 씁니다. 비밀 설정·모델·설치 부품은 넣지 않고 **깃이 관리하는 파일과 새로 만든 파일만** 묶습니다. 담당자 컴퓨터(macOS 또는 Linux 터미널)의 DOLIVE 폴더에서 실행합니다.

```text
git ls-files -z --cached --others --exclude-standard | COPYFILE_DISABLE=1 tar --null -T - -czf ../dolive-source.tar.gz
tar -tzf ../dolive-source.tar.gz | grep -E '(^|/)\.env($|\.local)|server/config/(livekit\.yaml|duckdns\.env|rooms\.txt|staff\.txt)$|node_modules/|apps/web/models/|\.next/|server/bin/|\.dorms-login/'
```

두 번째 명령은 **아무것도 출력하지 않아야 합니다.** 무엇이든 나오면 비밀값·큰 파일이 섞인 것이니 묶음을 지우고, 그 파일이 깃 제외 목록(`.gitignore`)에 들도록 담당자와 확인한 뒤 다시 묶습니다. 그다음 서버에 올려 풉니다.

```text
scp ../dolive-source.tar.gz root@203.0.113.10:/root/
```

서버에서:

```text
sudo mkdir -p /opt/dolive
sudo tar -xzf /root/dolive-source.tar.gz -C /opt/dolive
sudo rm /root/dolive-source.tar.gz
```

이어서 위 3·4단계를 똑같이 진행합니다. 이렇게 설치한 폴더는 깃 기록이 없어 `sudo dolivectl update`를 쓸 수 없습니다. 새 코드는 같은 방법으로 묶어 올린 뒤 `sudo dolivectl backup` → `sudo dolivectl stop` → `sudo tar -xzf 새파일 -C /opt/dolive` → `sudo /opt/dolive/scripts/linux/dolive-install.sh --build` 순서로 바꿉니다(새 코드에서 지운 파일은 서버에 남으니 담당자와 확인). 코드가 깃허브 main에 올라간 뒤에는 `git clone` 설치로 바꾸는 것을 권합니다: 백업 → `sudo dolivectl stop` → `sudo mv /opt/dolive /opt/dolive-old` → `sudo git clone ... /opt/dolive` → 옛 폴더에서 `apps/web/models`, `server/config/rooms.txt`, `server/config/staff.txt`를 같은 자리로 복사 → 설치 스크립트 실행 → 확인 뒤 `/opt/dolive-old` 삭제.

## 7. 윈도우 서버에서 옮겨 오기

윈도우 서버의 DOLIVE 폴더에서 아래 파일을 서버로 복사합니다. **반드시 윈도우 서버를 끈 뒤(끄기 버튼) 복사합니다.** 방송 목록이 복사 뒤에 바뀌지 않게 하기 위해서입니다.

| 윈도우 위치 | 서버 위치 | 필요 여부 |
| :--- | :--- | :--- |
| `server\config\rooms.txt` | `/opt/dolive/server/config/rooms.txt` | 기존 방송·비밀번호·방 주인을 유지하려면 필요 |
| `server\config\staff.txt` | `/opt/dolive/server/config/staff.txt` | 운영진이 있으면 필요 |
| `apps\web\.env.local` | `/opt/dolive/apps/web/.env.local` | 도름스 식별값·통화 키를 이어 쓰려면 필요. 설치 스크립트가 처음 한 번 읽어 `/etc/dolive/dolive.env`를 만듭니다(통화 키 이름이 `dolive`가 아니어도 이름·비밀값을 바꾸지 않고 그대로 씀) |
| `apps\web\models\supertonic\` | `/opt/dolive/apps/web/models/supertonic/` | 선택. 없으면 설치 스크립트가 받습니다 |

`livekit.yaml`, `duckdns.env`, `server\bin\*.exe`, `DOLIVE.lnk`, `node_modules`, `.next`는 Linux에서 쓰지 않으므로 옮기지 않아도 됩니다.

**통화 서버 키는 그대로 이어집니다**

- `.env.local`의 `LIVEKIT_API_KEY`(키 이름)와 `LIVEKIT_API_SECRET`(비밀값)은 키 이름이 `dolive`가 아니어도 **바꾸지 않고 그대로** `/etc/dolive/dolive.env`로 옮겨집니다. `.env.local`이 없는 새 설치만 키 이름 `dolive`와 새 비밀값을 만듭니다.
- Linux의 통화 서버는 이 한 쌍으로 입장권 확인과 퇴장 알림(빈 방의 채팅 정리)을 함께 합니다. 그래서 `server/linux/livekit.yaml`에는 키를 적지 않고, 윈도우의 `livekit.yaml`도 옮기지 않습니다.
- 키 이름은 영문·숫자와 `. _ -`, 비밀값은 영문·숫자와 `. _ ~ + / = -`만 쓸 수 있습니다. 다른 글자(따옴표·빈칸 등)가 있으면 설치 스크립트가 설정 파일을 만들지 않고 멈춥니다. 이때는 담당자와 함께 `.env.local`의 값을 새 임의 값으로 고친 뒤 설치 스크립트를 다시 실행합니다.
- 이미 `/etc/dolive/dolive.env`가 있으면 `.env.local`을 다시 읽지 않습니다. 이후에 키를 바꾸려면 설정 파일을 직접 고치고 `sudo dolivectl restart` 합니다.

**도름스 로그인 관련 파일 구분**

- 회원의 실제 로그인 상태는 서버 파일이 아니라 **각자의 브라우저 쿠키와 도름스 서비스**에 있습니다. 서버에서 옮길 로그인 기록은 없습니다. 같은 주소(도메인)를 계속 쓰면 브라우저에 남은 로그인으로 그대로 들어오고, 주소를 바꾸면 회원이 다시 로그인합니다.
- 도름스 연결 설정(사이트 식별값·사이트 주소)은 설정 파일 `/etc/dolive/dolive.env`의 `DORMS_CLIENT_ID`·`DORMS_SITE_URL`입니다(윈도우에서는 `.env.local`).
- `apps/web/.dorms-login.json`은 도름스 로그인 기능을 넣은 도구가 남긴 **연동 메타데이터**(판 번호·관리 파일 목록)이며 깃허브 코드에 들어 있습니다. 회원 정보나 로그인 상태가 아니므로 옮기거나 지우거나 고치지 않습니다.
- 윈도우 폴더에 `apps\web\.dorms-login\` 폴더가 있다면(깃허브에는 없음) 같은 자리(`/opt/dolive/apps/web/.dorms-login/`)로 함께 복사해 보존합니다. Linux 백업은 이 폴더와 `.dorms-login.json`이 있으면 함께 담습니다.

윈도우 PowerShell에서 복사하는 예입니다(Windows 10 이후에는 `scp`가 들어 있습니다). 먼저 서버에 받을 폴더를 만들고, 내 컴퓨터에서 올린 뒤, 서버에서 제자리로 옮깁니다.

```text
ssh root@203.0.113.10 "mkdir -p /root/dolive-move"
scp C:\DOLIVE\server\config\rooms.txt C:\DOLIVE\server\config\staff.txt C:\DOLIVE\apps\web\.env.local root@203.0.113.10:/root/dolive-move/
```

서버에서:

```text
sudo cp /root/dolive-move/rooms.txt /root/dolive-move/staff.txt /opt/dolive/server/config/
sudo cp /root/dolive-move/.env.local /opt/dolive/apps/web/
sudo rm -rf /root/dolive-move
```

그다음 [6번](#6-설치)의 4단계(설치 스크립트)부터 진행합니다. 주소(도메인)를 그대로 쓰면 도름스 등록을 바꿀 필요가 없습니다. 주소를 바꾸면 도름스에 등록한 주소도 함께 바꿉니다. 새 서버를 확인할 때까지 윈도우 폴더는 보관하되 **윈도우 서버는 켜지 않습니다.**

## 8. 실제 접속 확인

1. 점검 명령을 실행합니다. 아무것도 바꾸지 않고 설정·DNS·인증서·보안 경계·방화벽을 확인합니다.

   ```text
   sudo dolivectl doctor
   ```

   마지막 줄의 결과는 세 가지입니다.

   | 마지막 줄 | 뜻 |
   | :--- | :--- |
   | `서버 안 서비스와 DNS·HTTPS 준비 확인됨` | 설정·서비스·DNS·인증서 확인 완료. 바깥 방화벽과 휴대폰 실제 통화는 아래 3~5단계로 따로 확인 |
   | `서버 안 서비스는 정상이지만 바깥 배포 준비 …를 아직 확인하지 못했어요` | `[미확인]` 항목(DNS A 레코드, HTTPS 인증서, 공인 IP)이 남음. **운영 준비 완료가 아닙니다** |
   | `위의 [실패] 항목을 고쳐 주세요` | 설정 오류·서비스 꺼짐·내부 번호가 바깥에 열림 등. 먼저 고칩니다 |

   처음에는 `[미확인] HTTPS 인증서가 아직 없거나`가 나올 수 있습니다. DNS가 서버를 가리키고 443번이 열려 있으면 Caddy가 몇 분 안에 인증서를 받습니다. 진행 기록은 `sudo dolivectl logs caddy`.
2. 서버 안 기능 시험을 실행합니다. 네 목소리의 글 읽기, 서버 안 경로의 입장·채팅·사진·빈 방 정리, **참가자와 같은 바깥 주소(`wss://도메인` → Caddy → LiveKit)의 연결과 입장·퇴장**을 실제로 확인합니다. 시험용 방을 잠시 만들고 지우므로 **방송 중에는 실행하지 않습니다.** 바깥 주소 시험은 DNS·인증서가 준비되기 전에는 실패하는 것이 정상입니다.

   ```text
   sudo dolivectl selftest
   ```

3. 휴대폰에서 **와이파이를 끄고 모바일 데이터로** `https://live.example.com`을 엽니다.
4. 도름스 로그인 후 두 사람이 같은 방에 들어가 양쪽 목소리를 확인합니다. 이어 화면공유, 카메라, 채팅 글·사진, `/안녕하세요` 글 읽기, 도름네이션을 확인합니다.
5. 다른 통신사·회사·학교 와이파이에서도 한 번 들어가 봅니다. UDP가 막힌 곳에서는 7881번으로 연결됩니다.

## 9. 마스터로 들어가기 (SSH 터널)

윈도우에서는 서버 컴퓨터의 `http://localhost`로 들어온 사람이 마스터(모든 방을 관리하는 사람)였습니다. Linux 서버에는 화면이 없으므로 **관리자 컴퓨터에서 SSH 터널(서버 안으로 이어진 비밀 통로)을 열어** 같은 방식으로 들어옵니다. 바깥 주소(`https://live.example.com`)로는 누구도 마스터가 될 수 없습니다.

1. 관리자 컴퓨터의 PowerShell이나 터미널에서 실행하고, 창을 열어 둡니다.

   ```text
   ssh -N -L 3000:127.0.0.1:3000 -L 7880:127.0.0.1:7880 root@203.0.113.10
   ```

   (일반 계정을 만들었다면 `root` 대신 그 계정 이름.) 아무 글도 나오지 않고 멈춘 것처럼 보이면 정상입니다.
2. 같은 컴퓨터의 브라우저에서 **`http://localhost:3000`**을 엽니다. 로그인 없이 마스터로 들어옵니다. 통화도 터널의 7880번을 거칩니다(소리·영상은 그대로 서버 공인 IP로 갑니다).
3. 끝나면 방에서 나와 터널 창에서 `Ctrl+C`로 닫습니다.

마스터 권한은 SSH에 들어갈 수 있는 사람에게만 있습니다. SSH 키를 남과 나눠 쓰지 않습니다. 관리자 컴퓨터에서 3000번을 이미 다른 프로그램이 쓰면 `-L 13000:127.0.0.1:3000`처럼 앞 번호만 바꾸고 `http://localhost:13000`을 엽니다. 7880은 바꾸지 않습니다.

## 10. 매일 운영

서버는 켜 두면 계속 돌아가고, 서버 컴퓨터를 다시 켜도 자동으로 시작합니다. 명령은 SSH로 접속해서 씁니다.

| 하고 싶은 일 | 명령 |
| :--- | :--- |
| 상태 한눈에 보기 | `sudo dolivectl health` |
| 끄기 (방 안 사람들에게 방송 종료를 먼저 알림) | `sudo dolivectl stop` |
| 켜기 | `sudo dolivectl start` |
| 다시 켜기 (설정 파일을 고친 뒤 적용) | `sudo dolivectl restart` |
| 기록 보기 | `sudo dolivectl logs` 또는 `sudo dolivectl logs web` (`-f`를 붙이면 계속 보기) |
| 한 프로그램만 다시 켜기 | `sudo dolivectl recover web` (`livekit`, `caddy`도 가능). 직전 기록을 `/var/lib/dolive/recovery`에 보관 |
| 자세한 systemd 상태 | `sudo dolivectl status` |

다시 켜기·복구를 하면 방 안 사람들의 연결이 잠시 끊길 수 있습니다. 방송 중에는 꼭 필요할 때만 씁니다.

### 상태 페이지 (`/status`)

`https://도메인/status`에서 누구나 기능별 지금 상태와 지난 90일 기록을 봅니다. 입장 화면에는 이 페이지로 가는 표시를 두지 않습니다. 방 관리자는 채팅방 왼쪽 위 **관리자** 배지를 눌러 뜨는 방송 상태 창의 **서비스 상태** 칸에서 같은 내용을 봅니다.

- 웹이 1분마다 스스로 점검합니다. 웹 화면은 바깥 주소로 `/api/health/ping`을 불러 Caddy·인증서·웹을 함께 보고, 음성·카메라·화면공유는 통화 서버(`127.0.0.1:7880`), 도름스 로그인·도름네이션은 도름스 로그인 열쇠 주소, 글 읽기는 모델 파일과 최근 15분 동안 실제로 만든 시간을 봅니다.
- 한 번 실패로 바꾸지 않고 같은 결과가 두 번(약 2분) 이어지면 바꿉니다. 문제가 생기면 자동 사건이 열리고, 모두 정상이 되면 '해결'로 닫힙니다.
- 웹이 3분 넘게 꺼져 있었으면 다시 켤 때 그 시간을 웹 화면·채팅·글 읽기 장애로 적습니다. 1~2분 안에 다시 켜진 것은 세지 않습니다. `dolivectl update`는 웹을 끈 채 몇 분 동안 다시 만들므로, **업데이트 전에 아래 메모에 점검 시간을 적어 두면** 그 시간을 장애가 아니라 점검으로 셉니다.
- 가동률은 Statuspage 방식으로 (장애 분 + 느림 분 × 0.3)을 뺀 값입니다. 점검 시간은 빼지 않습니다.
- 기록은 `/opt/dolive/server/config/status-history.json`에 웹이 씁니다. 손으로 고치지 않습니다. 백업에 함께 들어가며, 지워지면 그날부터 다시 쌓입니다.

운영자가 알릴 사건과 점검 예정은 `status-notes.json`에 적습니다. 예시는 `server/linux/status-notes.example.json`입니다. 다시 켤 필요 없이 다음 요청부터 보입니다.

```text
sudo -u dolive cp /opt/dolive/server/linux/status-notes.example.json /opt/dolive/server/config/status-notes.json   # 처음 한 번
sudo -u dolive nano /opt/dolive/server/config/status-notes.json
```

- 시각은 `2026-11-13T04:00:00+09:00`처럼 한국 시간(`+09:00`)까지 씁니다.
- `components`에는 `web`(웹 화면), `voice`(음성·카메라), `share`(화면공유), `chat`(채팅), `tts`(글 읽기), `login`(도름스 로그인), `donation`(도름네이션)을 씁니다.
- 사건의 `impact`는 `minor`(느림) 또는 `major`(장애)입니다. `updates`는 새 소식을 위에 적고, 끝나면 `resolved`에 끝난 시각을 넣습니다. `resolved`가 없는 동안은 그 기능을 해당 상태로 보여 줍니다.
- 점검 시간(`maintenance`의 `start`~`end`)에는 그 기능을 '점검 중'으로 보여 주고, 그동안의 실패는 장애로 세지 않습니다. 끝나기 전까지 '예정된 점검'에 보입니다.
- JSON 모양이 틀리면 메모 전체를 쓰지 않고 `sudo dolivectl logs web`에 `[status]`로 알립니다. 틀린 항목 하나는 그 항목만 건너뜁니다.

## 11. 운영진과 방송 목록

권한(마스터·운영진·방 주인·회원·비회원)과 방송 만들기는 [첫 화면 안내](../../README.md#입장과-권한)를 따릅니다. 서버에서 관리하는 방법은 다음과 같습니다.

- Linux에는 켜기 창의 톱니바퀴가 없습니다. 운영진은 파일을 직접 고칩니다. 한 줄에 도름스 고유 번호 한 명 (숫자와 영어가 섞인 긴 번호. 닉네임과 아이디는 인정하지 않습니다).

  ```text
  sudo -u dolive nano /opt/dolive/server/config/staff.txt
  ```

  `sudo -u dolive`를 꼭 붙여서 실행 계정 소유로 저장합니다. 다시 켤 필요는 없습니다.
- 방송 목록(`rooms.txt`)은 입장 화면에서 고칩니다. 마스터는 [9번](#9-마스터로-들어가기-ssh-터널) 터널로 들어옵니다.
- 채팅 글·사진은 서버 메모리에만 있고 방이 비거나 웹이 다시 켜지면 사라집니다(윈도우와 같음).

### 도름스 연수 방

도름스에서 연수를 열고 장소로 DoLive를 고르면 연수마다 방이 하나 생깁니다. 주소는 `https://도메인/yeonsu/<연수 id>`이고 도름스 연수 소개의 'DoLive 방 들어가기'로 들어옵니다.

- 방 만들기 목록(최대 10개)과 따로, 지금 열린 연수가 입장 화면 방송 목록에 함께 보입니다. 연수를 연 선생님이 방장이고, 방장은 넘기지 않습니다.
- 들어올 수 있는지는 도름스가 정합니다. 연수 링크로 오든 목록으로 오든 입장 화면과 입장권을 줄 때마다 도름스에 서명한 요청으로 묻습니다. 신청하지 않은 사람과 비회원은 들어오지 못합니다. 운영진(`staff.txt`에 적은 도름스 고유 번호)만 신청 없이 열린 연수에 들어옵니다.
- 서명 비밀값을 `/etc/dolive/dolive.env`에 넣어야 합니다. 도름스 쪽 설정과 **같은 값**(32자 이상)이어야 하며, 값은 담당자에게 따로 받습니다.

  ```text
  sudo nano /etc/dolive/dolive.env      # DORMS_YEONSU_SECRET=받은값 한 줄을 더함
  sudo dolivectl restart
  ```

  비워 두면 연수 방에는 아무도 들어오지 못하고(“도름스에서 확인하지 못했어요”) 다른 방은 그대로 씁니다.
- 들여보낸 연수 방은 `/opt/dolive/server/config/yeonsu-rooms.json`에 남아 다시 켜도 알아봅니다. 끝나는 시간이 되면 방을 닫고, 끝난 지 하루 지난 기록은 저절로 지웁니다. 손으로 고칠 필요는 없습니다.
- 연수 참석 기록(누가 왔는지, 들어오고 나간 시각, 머문 시간)은 `/opt/dolive/server/config/yeonsu-attendance/<연수 id>.json`에 남습니다. 통화 서버의 입·퇴장 알림과 1분마다 하는 인원 대조로 적고, 연수가 끝난 지 30일 지나면 저절로 지웁니다. 연수를 연 선생님만 방 안의 `참석 기록` 단추나 `https://dolive.site/<짧은 연수 번호>/attendance`에서 봅니다. 운영진과 마스터 화면에는 보이지 않습니다.

### 구글 목소리 (글 읽기)

`/글`을 읽는 목소리는 먼저 구글(Google Cloud Text-to-Speech, Chirp 3: HD, 도쿄)에 맡기고, 안 되면 서버가 직접(Supertonic) 만듭니다. 서버 CPU로 목소리를 만드는 동안 통화 서버가 밀려 화면이 끊기던 것을 줄이려는 것입니다.

- 서연·하은·민준·마왕 이름은 그대로이고, 구글 쪽 목소리는 차례로 Kore·Leda·Charon·Charon(낮춤)입니다. 바꾸려면 `apps/web/lib/dolive.ts`의 `cloud` 값을 고칩니다.
- 켜려면 API 키를 `/etc/dolive/dolive.env`에 넣습니다. 키는 Google Cloud 프로젝트에서 **Text-to-Speech API만, 이 서버의 공인 IP에서만** 쓰도록 묶어서 만듭니다. 서버 IP가 바뀌면 키의 허용 IP도 고쳐야 합니다.

  ```text
  sudo nano /etc/dolive/dolive.env      # GOOGLE_TTS_API_KEY=받은값 한 줄을 더함
  sudo dolivectl restart
  ```

  비워 두면 예전처럼 서버 목소리로만 읽습니다. 끄고 싶을 때도 이 줄을 지우고 다시 켜면 됩니다.
- 다음 경우에는 그 문장만 서버 목소리로 읽습니다: 글자가 두 자 이하인 글("네", "ㅎㅎ". 구글이 소리 없이 돌려줄 때가 많음), 구글이 제때 답하지 않거나 실패할 때(연달아 세 번이면 1분 동안 구글을 부르지 않음), 이번 달 보낸 글자가 90만 자를 넘었을 때(무료 구간은 한 달 100만 자). 그래서 같은 이름의 목소리가 문장에 따라 조금 다르게 들릴 수 있습니다.
- 이번 달 보낸 글자 수는 `/opt/dolive/server/config/tts-usage.json`에 남습니다(다시 듣기도 셉니다). 구글 청구는 Google Cloud 콘솔에서 따로 확인합니다.
- 채팅 글이 구글로 나갑니다(이모지는 빼고 보냅니다). 소리는 예전처럼 어디에도 저장하지 않습니다.
- 다시 켠 뒤 `sudo dolivectl logs web`에 `[voice] 구글 목소리가 연달아 실패해…`가 보이면 키 값, 허용 IP, Google Cloud 결제 연결을 확인합니다.

## 12. 백업과 복원

```text
sudo dolivectl backup
```

`/var/backups/dolive/dolive-backup-날짜-시각.tar.gz`가 생깁니다. 들어가는 것: 설정 파일(`/etc/dolive/dolive.env`), 방송 목록, 운영진, 옮겨 온 `.env.local`, 도름스 연동 메타데이터(`.dorms-login.json`, 있으면 `.dorms-login` 폴더), 연수 방 기록(`yeonsu-rooms.json`), 연수 참석 기록(`yeonsu-attendance` 폴더), 상태 페이지 기록과 운영자 메모(`status-history.json`, `status-notes.json`), Caddy 인증서·ACME 계정. 모델까지 넣으려면 `--with-models`를 붙입니다(약 400MB).

- 백업에는 비밀값과 방 비밀번호, 연수 참석자 이름이 있습니다. **서버 밖 개인 보관 장소로 옮기고**, 공개 링크·깃허브에 올리지 않습니다.
- 웹이 켜진 채 백업해도 됩니다. 웹이 쓰는 중인 임시 파일(`*.tmp`)은 담지 않습니다.
- 백업 파일은 root만 읽을 수 있습니다(권한 600). root로 접속한다면 관리자 컴퓨터에서 `scp root@203.0.113.10:/var/backups/dolive/dolive-backup-*.tar.gz .`로 가져옵니다. 일반 계정이면 서버에서 `sudo cp /var/backups/dolive/파일이름 ~/ && sudo chown $USER ~/파일이름`로 복사해 가져온 뒤 서버의 복사본은 지웁니다.
- 연달아 백업해도 이름이 겹치지 않고, 이미 있는 백업 파일을 덮어쓰지 않습니다. 백업 중 공간 부족 등으로 실패하면 `[실패]`로 끝나고 반쪽 파일을 남기지 않습니다.
- 다른 폴더에 두려면 `sudo dolivectl backup /root/dolive-backups`처럼 전체 경로를 적습니다. 없는 폴더는 root 전용(700)으로 만들고, 이미 있는 폴더는 소유자·권한·다른 파일을 바꾸지 않습니다. DOLIVE 코드 폴더(`/opt/dolive`), `/etc`, `/var/lib/dolive`, `/tmp`처럼 서비스·시스템이 쓰거나 누구나 쓸 수 있는 폴더는 거절합니다.
- **현재 서버 밖에 남는 사본은 이 백업 파일뿐입니다.** Contabo 스냅샷은 30일 뒤 지워지고 내려받을 수 없으며, 자동 백업(Auto Backup)은 유료 추가 기능이라 쓰지 않습니다. 백업 파일을 관리자 컴퓨터 등 서버 밖에 정기적으로 옮겨 둡니다.
- 업데이트와 복원은 시작 전에 자동으로 백업을 하나 더 만듭니다(같은 규칙). 그 백업을 만들지 못하면 아무것도 바꾸지 않고 멈춥니다.

되살리기:

```text
sudo dolivectl restore /var/backups/dolive/dolive-backup-20261014-120000-000.tar.gz
```

복원은 지금 상태를 먼저 따로 백업한 뒤, 방송을 닫고 서버를 끄고 파일을 되돌리고 다시 켭니다. 끝에 `--no-start`를 붙이면 되돌린 뒤 켜지 않습니다(새 서버로 옮길 때). 되살린 설정 파일의 공인 IP가 이 서버에 없으면 고치라고 알려 줍니다.

폴더(인증서, `.dorms-login`, `yeonsu-attendance`)는 백업 시점 그대로 바꿔 넣으므로 백업 뒤에 생긴 파일은 남지 않습니다. 백업에 없는 항목은 서버에 있는 것을 그대로 둡니다. 그래서 연수·출석·상태 기록이 들어가기 전에 만든 옛 백업을 되살려도 서버의 이 기록은 지워지지 않습니다(옛 백업 시점으로 돌아가지도 않습니다).

### 새 서버로 옮기기

옛 서버의 방송 목록·운영진·설정·인증서를 새 서버로 옮기는 순서입니다. 2026-12-02에 DigitalOcean에서 Contabo로 옮길 때 실제로 한 순서를 반영했습니다([Contabo 이전 기록](../2026-12-02_Contabo_이전.md)). **새 IP와 DNS를 정하기 전에는 새 서버를 켜지 않습니다.** 옛 IP로 켜진 통화 서버가 잘못된 주소를 알려 주는 일을 막기 위해서입니다.

1. 새 서버를 [3번](#3-서버-만들기)처럼 만들고(열쇠 넣기, VNC, UDP 버퍼 설정) [5번](#5-방화벽)의 ufw와 SSH 설정을 합니다. 새 공인 IP를 적어 둡니다. **재부팅이 필요한 일은 여기서 끝냅니다.** 설치한 뒤에 재부팅하면 서버가 저절로 켜지기 때문입니다.
2. [6번](#6-설치)의 1·2단계(기본 도구, 코드 받기)를 합니다.
3. **모델 준비까지 설치하되 켜지 않습니다.** 모델(약 400MB)을 받고 웹 화면을 만듭니다. 여기서 만든 설정 파일은 다음 단계에서 백업의 것으로 바뀝니다. `--no-start`로 설치해도 부팅 때 자동으로 켜지는 설정(`dolive.target`)은 켜지므로, 설치 뒤 바로 끕니다.

   ```text
   sudo /opt/dolive/scripts/linux/dolive-install.sh --no-start --domain 같은도메인 --public-ip 새IP
   sudo systemctl disable dolive.target
   ```

4. 전환 날짜를 정합니다. **인증서 갱신 시기와 겹치지 않게 합니다.** Caddy는 인증서가 끝나기 약 한 달 전부터 갱신을 시도하는데, 옛 서버와 새 서버가 오가는 동안 갱신이 일어나면 꼬일 수 있습니다. 인증서가 끝나는 날은 브라우저의 인증서 정보에서 봅니다. 방송이 없는 시간을 고르고, 상태 페이지 메모에 점검 시간을 적어 둡니다([상태 페이지](#상태-페이지-status)).
5. (선택) 예행연습: 옛 서버의 백업으로 새 서버에서만 켜서 `doctor`, `selftest`를 돌려 봅니다. 이때 새 서버의 `/etc/hosts`에 `새IP 도메인` 줄을 넣어 도메인이 자기 자신을 가리키게 하면, **`doctor`의 A 레코드 확인은 실제 DNS가 아니라 이 줄을 본 결과입니다.** 끝나면 새 서버를 끄고 그 줄을 지웁니다. Contabo의 cloud-init이 재부팅 때 `/etc/hosts`를 다시 쓰므로, 예행연습 중에는 재부팅하지 않습니다.
6. 전환할 때 옛 서버에 방송 중인 사람이 없는지 확인하고 `sudo dolivectl stop`으로 끈 뒤 `sudo dolivectl backup`으로 마지막 백업을 만들어 관리자 컴퓨터로 가져옵니다. 이후 옛 서버는 켜지 않습니다.
7. 백업 파일을 새 서버에 올리고(예: `scp dolive-backup-….tar.gz root@새IP:/root/`) **켜지 않고** 되살립니다. 설정 파일·방송 목록·운영진·도름스 연동 파일·연수 방과 참석 기록·상태 페이지 기록과 메모·인증서가 돌아옵니다. 옛 서버의 `dolivectl`이 연수·출석·상태 기록을 백업에 넣기 전 판이면 이 기록은 백업에 없으니, 옛 서버의 `/opt/dolive/server/config/`에서 따로 옮깁니다.

   ```text
   sudo dolivectl restore /root/dolive-backup-….tar.gz --no-start
   ```

8. 공인 IP를 새 값으로 확정합니다. `sudo nano /etc/dolive/dolive.env`에서 `DOLIVE_PUBLIC_IP=`를 새 IP로 고치고 저장합니다. 주소(도메인)를 바꾼다면 `DOLIVE_DOMAIN`, `LIVEKIT_PUBLIC_URL`, `DORMS_SITE_URL`도 함께 고치고 도름스 등록 주소도 바꿉니다.
9. DNS A 레코드를 새 IP로 바꿉니다([4번](#4-주소dns-연결)). 내 컴퓨터에서 `nslookup 도메인`이 새 IP를 보여 줄 때까지 기다립니다.
10. 부팅 때 자동으로 켜지게 되돌리고 켭니다. 켜질 때 설정 파일을 읽으므로 통화 서버가 새 IP를 씁니다.

    ```text
    sudo systemctl enable dolive.target
    sudo dolivectl start
    sudo dolivectl doctor
    sudo dolivectl selftest
    ```

11. [8번](#8-실제-접속-확인)의 휴대폰 확인을 합니다. 옛 서버는 되돌릴 때를 위해 전원만 끈 채 남겨 둡니다. 되돌릴 일이 없다고 정한 뒤 정리하면 요금이 멈춥니다(정리 전에 백업을 다시 확인).

이미 켜져 있는 서버에서 설정 파일을 고쳤다면 `sudo dolivectl restart` 또는 설치 스크립트를 다시 실행해야 적용됩니다.

## 13. 새 버전으로 바꾸기

1. 사람들에게 점검 시간을 알립니다. 상태 페이지 메모(`status-notes.json`)의 `maintenance`에 그 시간을 적으면 `/status`에 예정 점검으로 보이고, 업데이트로 꺼진 시간을 장애로 세지 않습니다([상태 페이지](#상태-페이지-status)).
2. 실행합니다.

   ```text
   sudo dolivectl update
   ```

   이 명령은 백업 → 방송 닫기 → 새 코드 받기(`git pull --ff-only`와 같음) → 설치 부품·웹 화면 다시 만들기 → 켜기 → 응답 확인을 차례로 합니다. 보통 몇 분 걸립니다.
3. **실패하면 자동으로 이전 코드와 이전 웹 화면으로 되돌려 다시 켭니다.** 화면에 실패 이유와 기록 위치(`/var/lib/dolive/build.log`)가 나옵니다. 되돌린 뒤에도 켜지지 않으면 백업으로 [복원](#12-백업과-복원)합니다.
4. 이 명령은 `git clone`으로 설치한 서버에서만 씁니다. [깃허브에 아직 없는 코드로 설치하기](#깃허브에-아직-없는-코드로-설치하기)로 설치했다면 그 절의 바꾸는 순서를 따릅니다.
5. 서버에서 코드를 직접 고친 적이 있으면 덮어쓰지 않으려고 멈춥니다. 강제로 덮어쓰지 말고 유지보수 담당자와 확인합니다.
6. 끝나면 [8번](#8-실제-접속-확인)의 휴대폰 확인을 합니다.

Node.js·LiveKit·Caddy·모델의 버전은 [server/linux/versions.env](../../server/linux/versions.env)에 고정되어 있습니다. 유지보수 담당자가 이 파일의 버전과 공식 체크섬을 바꿔 올리면, 업데이트 때 설치 스크립트가 새 프로그램을 받아 체크섬을 확인한 뒤 다시 켭니다(업데이트는 세 프로그램을 모두 잠시 끄고 켭니다). 체크섬이 다르면 받은 파일을 쓰지 않고 멈춥니다.

## 14. 문제가 생겼을 때

먼저 `sudo dolivectl health`와 `sudo dolivectl doctor`를 실행합니다. 기록을 다른 사람에게 보낼 때는 비밀값·개인정보가 없는지 확인합니다.

| 증상 | 확인 순서 |
| :--- | :--- |
| 설치가 중간에 멈춤 | 화면의 `[실패]` 줄과 `/var/lib/dolive/build.log`로 원인을 고친 뒤 같은 설치 명령을 다시 실행. 앞서 파일만 바뀌고 적용되지 못한 프로그램을 이번에 다시 켭니다 |
| 설치 중 "체크섬이 달라요" | 받는 중 파일이 깨졌거나 배포처가 바뀐 것. 다시 실행해 보고, 계속되면 유지보수 담당자에게 알립니다. 무시하고 넘기지 않습니다 |
| 웹 화면 만들기 실패 | `/var/lib/dolive/build.log` 끝부분 → 메모리 부족이면 서버 사양 확인 → 설치 스크립트를 `--build`로 다시 실행 |
| 바깥 주소가 안 열림 | DNS A 레코드가 서버 IP인지 → 서버 방화벽(ufw)의 443(`sudo ufw status`) → `sudo dolivectl logs caddy` |
| 인증서 오류 | A 레코드와 AAAA 레코드(다른 곳을 가리키면 지우기) → 443 허용 → Cloudflare 주황 구름 끄기 → Caddy 기록. 인증서를 여러 번 실패하면 발급처가 잠시 막을 수 있으니 원인을 고친 뒤 기다립니다 |
| 입장은 되지만 소리·영상이 안 옴 | 방화벽의 TCP 7881, UDP 50000~60000 → 설정의 `DOLIVE_PUBLIC_IP`가 이 서버의 실제 공인 IP인지 → 고쳤다면 `sudo dolivectl restart` → `sudo dolivectl logs livekit`의 `starting LiveKit server` 줄의 `nodeIP`가 그 IP인지 |
| 입장권 오류 | `/etc/dolive/dolive.env`의 `LIVEKIT_API_KEY`·`LIVEKIT_API_SECRET`이 비어 있거나 쓸 수 없는 글자가 있는지(`sudo dolivectl doctor`), 고친 뒤 `restart` 했는지. 키 이름은 `dolive`가 아니어도 됩니다 |
| 통화 서버가 계속 꺼짐 | `sudo dolivectl logs livekit`에서 `[실패]` 줄. 설정이 빠진 경우 다시 켜기를 멈추고 이유를 적어 둡니다 |
| 도름스 로그인 실패 | 도름스 사이트 등록·허용 → `DORMS_CLIENT_ID` → `DORMS_SITE_URL`이 `https://도메인`인지 → 도름스에 등록한 사이트 주소가 지금 도메인과 같은지 |
| 연수 방에 아무도 못 들어옴 | 입장 화면이 '잠시 뒤 다시 들어와 주세요'면 `DORMS_YEONSU_SECRET`이 있는지·도름스와 같은 값인지 → 고친 뒤 `restart` 했는지 → `sudo dolivectl logs web`. '신청이 확정되면' 등 다른 안내는 도름스 연수 설정 문제입니다 |
| 도름네이션이 안 됨 | 도름스 관리자 승인이 끝났는지(사이트 카드의 상태) → 보내는 사람이 처음 한 번 보내기를 허용했는지 → 오늘 한도(하루 3도름) |
| 글 읽기 실패 | `sudo dolivectl selftest` → `sudo dolivectl logs web` → 모델 파일(`doctor`) → CPU 사용률(`top`) |
| 글 읽는 목소리가 예전 목소리로 돌아감 | `sudo dolivectl logs web`의 `[voice]` 줄 → `GOOGLE_TTS_API_KEY`가 있는지 → 키의 허용 IP가 지금 서버 IP인지 → `server/config/tts-usage.json`의 글자 수(90만 자 넘으면 다음 달까지 서버 목소리) |
| 빈 방 채팅이 안 지워짐 | `selftest` 결과 → `sudo dolivectl logs livekit`에서 webhook 오류 |
| SSH가 갑자기 안 됨 | 등록한 SSH 키를 가진 컴퓨터인지 → ufw의 22번 규칙(모두 허용인지, IP로 묶었다면 IP가 바뀌었는지) → 제어판의 VNC로 들어가 확인 |
| `dolivectl stop` 뒤 `dolive-web`이 `failed`로 보임 | 꺼진 것이며 문제가 아닙니다. 웹(Next.js)이 끌 때 143으로 끝나는데 실행 설정에 이를 정상 종료로 보는 줄(`SuccessExitStatus=143`)이 없어서 그렇게 보입니다. `sudo dolivectl start`로 다시 켜집니다 |

## 15. 사양과 한계

- **목표**: 평소 10~20명, 최대 50명, 방송 약 3시간, 주 4~5회. 방송(방)은 최대 10개(방 개수보다 동시 참가자 수가 부담을 정합니다). 화면공유를 보는 사람이 많고 일부만 마이크·카메라를 켜는 사용을 기준으로 합니다. 전송량은 화면공유 1080p30 기준으로 참가자 한 명 평균 6Mbps로 어림합니다([2번](#데이터-전송량트래픽-어림-계산)).
- **4 vCPU / 8GB는 시작 사양**이고, 현재 서버는 4 vCPU / 8GB(Contabo Cloud VPS Plus 4)입니다. 50명 동시 접속과 그 상태의 글 읽기는 **실제 부하시험을 하지 않았으므로 보장하지 않습니다.** Contabo 제어판에는 경보와 CPU·메모리·전송량 그래프가 없으므로, 처음 몇 번의 큰 방송에서 서버 안에서 확인합니다([18번](#18-실제-운영-전-확인-순서)). CPU가 오래 80%를 넘거나 소리가 끊기면 더 큰 사양으로 바꿉니다. Contabo 제어판의 **Upgrade VPS**로 더 큰 요금제로 바꿉니다. 디스크 종류가 같으면 데이터를 그대로 두는 Live migration을 고를 수 있고, 디스크 종류가 바뀌면(예: SSD → NVMe) **Fresh setup만 되어 디스크가 모두 지워집니다.** Fresh setup은 IP를 그대로 두지만 등록한 SSH 키를 넣어 주지 않으므로, `cntb reinstall instance <id> --imageId <이미지> --sshKeys <키 id> --defaultUser root`로 한 번 더 깔아 열쇠를 넣습니다. 그 전에 [12번](#12-백업과-복원)의 `backup --with-models` 파일을 서버 밖에 둡니다. 내리기(다운그레이드)는 안 됩니다.
- Cloud VPS Plus 4의 포트 속도는 500Mbit/s라 50명(약 300Mbps)까지 들어갑니다([2번](#데이터-전송량트래픽-어림-계산)).
- Plus 계열도 호스트를 나눠 쓰는 공유 CPU입니다. 2026-12-11 측정에서 길게 멈추는 일은 없었지만 계산 시간이 가끔 2배쯤 흔들렸습니다. 전용 CPU는 Cloud VDS 계열뿐입니다.
- 서버가 통째로 꺼져도 알려 주는 경보가 없습니다. `/status`는 서버 안에서 하는 점검이라 서버가 꺼지면 알리지 못합니다.
- 글 읽기는 모든 방송이 한 줄로 차례를 기다립니다. 웹은 의도적으로 한 프로세스만 씁니다(채팅·사진·글 읽기 순서가 그 메모리에 있기 때문).
- 채팅 사진은 합쳐서 300MB까지 메모리에 둡니다.
- TURN(통신을 중계하는 별도 서버)은 설정하지 않았습니다. UDP와 7881번이 모두 막힌 회사·학교 망에서는 연결되지 않을 수 있습니다.

## 16. 파일 위치

| 위치 | 내용 |
| :--- | :--- |
| `/opt/dolive` | DOLIVE 코드 (실행 계정 `dolive` 소유) |
| `/etc/dolive/dolive.env` | 도메인·공인 IP·통화 키·도름스 설정 (root와 `dolive`만 읽음) |
| `/opt/dolive/server/config/rooms.txt`, `staff.txt` | 방송 목록·운영진 (윈도우와 같은 형식) |
| `/opt/dolive/server/config/yeonsu-rooms.json` | 도름스 연수 방 기록 (웹이 쓰고 지움, 백업에 들어감) |
| `/opt/dolive/server/config/yeonsu-attendance/` | 연수 참석 기록 (웹이 쓰고 30일 뒤 지움, 연 선생님만 봄, 백업에 들어감) |
| `/opt/dolive/server/config/status-history.json`, `status-notes.json` | 상태 페이지 기록(웹이 씀)·운영자 메모(사건·점검 예정), 백업에 들어감 |
| `/opt/dolive/server/config/tts-usage.json` | 이번 달 구글 목소리로 보낸 글자 수 (웹이 씀) |
| `/opt/dolive/apps/web/models/supertonic` | 글 읽기 모델 (구글 목소리가 안 될 때 씀) |
| `/opt/dolive/server/bin` | 받은 Node.js·LiveKit·Caddy (버전 기록 `.versions`) |
| `/var/lib/private/dolive-caddy` | HTTPS 인증서·ACME 계정 (지우면 인증서를 새로 받음) |
| `/var/lib/dolive` | 웹 빌드 기록(`build.log`), 복구 기록(`recovery`) |
| `/var/lib/dolive-applied` | 각 프로그램이 마지막으로 정상 기동한 파일·설정의 지문 (설치 재실행 때 다시 켤지 판단, root 전용) |
| `/var/backups/dolive` | 백업 파일 |
| `server/linux/` | Linux용 Caddy·LiveKit·systemd 설정, 고정 버전과 체크섬 |
| `scripts/linux/` | 설치 스크립트, `dolivectl`, 시험 도구 |
| 기록 | `journalctl` (`sudo dolivectl logs`) |

## 17. 확인한 것과 아직 확인하지 못한 것

개발용 컴퓨터(Apple 칩)에서 시험 전용 가상 머신을 만들고, 그 안의 Ubuntu 24.04 **ARM64** 컨테이너에서 systemd로 실제 설치·운영 명령을 시험했습니다(`scripts/linux/tests/container-test.sh`). 인증서는 Caddy 내부 시험 인증서만 썼고, 시험 중 외부 인증서 발급처에는 연결하지 않았습니다.

| 시험 묶음 | 확인한 내용 |
| :--- | :--- |
| 첫 설치 | 프로그램·모델 체크섬, 세 서비스 실행·자동 시작(각각 확인), 실행 계정, 비밀값이 Caddy·명령줄에 없음, LiveKit이 설정의 공인 IP 사용 |
| 번호와 주소 | 3000·7880은 127.0.0.1만, 7881·443은 바깥, Caddy 관리 창구 없음, `localhost`가 IPv4·IPv6 둘 다일 때 웹·통화 연결 |
| 마스터 경계 | 바깥 주소·위조 헤더·Host/SNI 위조로 마스터 불가, 서버 안·SSH 터널에서만 마스터 |
| 점검과 기능 시험 | `doctor`가 인증서 미확인(끝 코드 2)·확인 완료(0)·바깥 주소에 열린 내부 번호(1)를 구분, `selftest`의 네 목소리 글 읽기, 서버 안 입장·채팅·사진·빈 방 정리, **`wss://도메인` → Caddy 경유 WebSocket 연결과 SDK 입장·퇴장** |
| 다시 설치 | 설정·방송 목록·운영진·모델·인증서 보존, 바뀐 것 없으면 다시 켜지 않음. **설치가 다시 켜기 단계에서 실패한 뒤 다시 실행하면 바뀐 공인 IP·Caddy 설정이 실행 중 프로그램에 적용**, Caddy 설정만 바뀌면 Caddy만 다시 켬 |
| 복구·끄기·켜기·재부팅 | 한 프로그램만 다시 켜기, 강제 종료 뒤 자동 재기동, 재부팅 뒤 자동 시작과 인증서 유지 |
| 백업과 복원 | 연달아 만든 두 백업이 서로 다른 파일이고 각 시점 내용 그대로 복원, 복원 직전 자동 백업도 새 파일, 기존 폴더의 소유자·권한·다른 파일 보존, 새 폴더 700, 코드·서비스·임시 폴더 거절, 공간 부족 시 실패 보고와 반쪽 파일 없음 |
| 새 서버로 옮기기 | 켜지 않고 설치(모델 받기) → 켜지 않고 복원 → 새 IP 확정 → 켜기: 설정·방송 목록·운영진·인증서 보존, 실행 중 LiveKit이 새 IP 사용, `doctor`·`selftest` 통과 |
| 업데이트 | 성공, 깨진 코드면 실패 보고 후 이전 코드로 되돌려 정상 기동 |
| 기존 통화 키 옮기기 | 시험용으로 새로 만든 윈도우식 `.env.local`(키 이름 `dolive` 아님, 임의 비밀값)로 설치: 이름·비밀값이 그대로 옮겨지고(비밀값은 해시로 비교) 입장권 키와 퇴장 알림 키가 같은 키, `doctor`·`selftest`(네 목소리, 마지막 퇴장 때 빈 방 정리, `wss://도메인` 입장·퇴장) 통과, 다시 설치·재부팅 뒤에도 보존. 쓸 수 없는 글자가 든 값은 설치가 설정 파일을 만들지 않고 멈추고, 설정 파일에 잘못 넣으면 LiveKit이 설정 오류로 멈춤(반복 재시작 없음). 새 설치의 기본 키 이름 `dolive`도 같은 시험에서 확인 |
| 안전 | systemd 설정 검사, 외부 ACME 기록·계정 저장소 없음, 시험 가상 머신의 binfmt 등록이 시험 전후 같음 |

**x86-64**(실제 운영 서버와 같은 종류)는 에뮬레이션이 불안정해(설치 부품 설치 중 충돌, Caddy 실행 간헐 충돌) systemd 전체 시험을 하지 못했습니다. 에뮬레이션으로는 프로그램 받기·체크섬, 설치 부품(`npm ci`), 네이티브 모듈 불러오기, 세 목소리 글 읽기 합성만 따로 확인했고, 속도 값은 성능 근거가 아닙니다.

2026-12-02에 실제 x86-64 서버(Contabo Cloud VPS 6, Ubuntu 24.04)로 옮기면서 다음을 확인했습니다([Contabo 이전 기록](../2026-12-02_Contabo_이전.md)).

- x86-64 서버에서의 설치·기동 전체, `doctor`(끝 코드 0)·`selftest`(네 목소리, 서버 안 경로, `wss://도메인` 입장·퇴장) 통과
- 켜지 않고 설치 → 켜지 않고 복원 → 새 IP 확정 → 켜기
- 연수·출석·상태 기록이 들어가는 새 판 백업과 복원
- 옛 서버에서 옮겨 온 Let's Encrypt 인증서로 HTTPS
- 휴대폰 모바일 데이터로 접속과 통화(사용자가 확인)

다음은 **아직 확인하지 못했습니다.** [18번](#18-실제-운영-전-확인-순서) 순서로 확인하세요.

- 실제 도메인으로 Let's Encrypt 인증서를 새로 받기와 갱신(443번 방식). 지금 인증서는 옛 서버에서 옮겨 온 것입니다
- 10명 이상 동시 접속 부하 (50명은 보장하지 않음)
- 백업과 복원 가운데 컨테이너 시험과 위 확인에 들지 않은 경우

## 18. 실제 운영 전 확인 순서

실제 방송 공지 전에 아래를 순서대로 하고 결과를 적어 둡니다. 한 단계가 실패하면 다음으로 넘어가지 않습니다.

1. **주소와 인증서**: DNS A 레코드 → `sudo dolivectl doctor` 마지막 줄이 `DNS·HTTPS 준비 확인됨`인지(끝 코드 0). 관리자 컴퓨터 브라우저에서 `https://도메인`이 경고 없이 열리는지.
2. **서버 안 기능**: `sudo dolivectl selftest`가 `[실패]` 없이 끝나는지(글 읽기 네 목소리, 서버 안 경로, 바깥 `wss://` 경로).
3. **휴대폰 바깥 접속**: 와이파이를 끈 휴대폰(가능하면 통신사 두 곳)과 다른 망의 컴퓨터로 입장 → 양방향 목소리, 화면공유 보기·하기, 카메라, 채팅 글·사진, `/` 글 읽기.
4. **도름스·도름네이션**: 회원 로그인·로그아웃, 비회원 입장, 운영진·방 주인 권한, 도름네이션 소액 1건과 화면 표시. 실패하면 도름스 등록 주소와 `DORMS_SITE_URL`부터 확인.
5. **사람 수를 늘려 시험 방송**: 10명 → 20명 → 50명 순서로 단계마다 따로 합니다. 각 단계는 화면공유 1개를 모두가 보고, 일부(예: 2~3명)만 카메라·마이크를 켜고, 중간중간 `/` 글 읽기를 넣어 **목표 3시간**(최소 1시간)을 유지합니다. 50명을 모으기 어렵다면 그 단계는 "미확인"으로 남깁니다.
6. **단계마다 기록할 것**

   | 관찰 항목 | 보는 곳 | 기록 |
   | :--- | :--- | :--- |
   | CPU 사용률(최고·평균) | 서버의 `top` (Contabo 제어판에는 그래프가 없음) | 오래 80%를 넘는지 |
   | 메모리 사용량 | 서버의 `free -h` | 남은 메모리, 스왑 사용 여부 |
   | 전송량 | 서버의 `ip -s link` (방송 앞뒤 TX 바이트 차이) | 1시간당 GB → [2번](#데이터-전송량트래픽-어림-계산)의 1인 2.7GB 가정과 비교 |
   | 끊김·지연 | 참가자 체감, `sudo dolivectl logs livekit` | 소리 끊김·화면 멈춤 시각, 다시 들어온 사람 수 |
   | 글 읽기 대기 | 실제 방송 중 체감 | 입력 뒤 읽기까지 걸린 시간 |
   | 프로그램 재시작 | `sudo dolivectl status`, `sudo dolivectl logs` | 방송 중 자동 재시작이 있었는지 |

7. **판단**: 각 단계에서 CPU가 오래 80%를 넘거나 끊김이 반복되면 더 큰 사양으로 바꾸고 그 단계를 다시 합니다. 시험한 최대 인원까지만 "확인됨"으로 적고, 시험하지 않은 인원(예: 50명)은 보장하지 않습니다.
