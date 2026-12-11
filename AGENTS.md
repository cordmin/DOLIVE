# DOLIVE 작업 지침

## 사용자와 말하는 법

- 한국어로 쉽게 말한다. 결론부터 짧게 적고, 사용자가 할 일은 순서대로 적는다.
- 이모지를 쓰지 않는다. 디자인 후보는 그림 파일로 먼저 보여 준다.
- 사용자가 고른 화면 글자와 목소리를 임의로 바꾸거나 지우지 않는다. 휴대폰 화면은 PC 작업 때문에 바꾸지 않는다.
- 커밋과 올리기는 사용자가 요청한 범위에서만 한다. 메시지는 쉬운 한국어로 적는다.

## 현재 운영

- 방송 주소는 `https://dolive.site/`이며 2026-12-02부터 Contabo 가상 서버(도쿄)에서 운영한다. 2026-12-11부터 요금제는 Cloud VPS Plus 4(4 vCPU, 8GB)다. 2026-12-02까지는 DigitalOcean Droplet에서 운영했고 지금은 쓰지 않는다.
- 집 PC 서버와 `dolive.duckdns.org`는 더 이상 사용하지 않는다. `scripts/start_dolive.ps1`, 서버 켜기 창, `DOLIVE.lnk`를 실행하지 않는다. 옛 Windows 파일은 과거 운영 자료이다.
- 실제 서버 운영 방법은 `docs/linux/README.md`를 먼저 읽는다. 전환 기록은 집 서버에서 옮긴 `docs/2026-10-14_VPS_전환.md`와 Contabo로 옮긴 `docs/2026-12-02_Contabo_이전.md`이다.
- 현재 서버에서 확인한 설치 위치는 `/opt/dolive`, 운영 설정은 `/etc/dolive/dolive.env`이다. 다른 서버로 옮기면 실제 위치를 다시 확인한다.
- 이 관리자 컴퓨터의 서버 접속은 `ssh root@dolive.site`(사용자 폴더의 `~/.ssh/id_ed25519` 열쇠, 비밀번호 로그인 꺼짐)로 확인했다. 앞으로는 화면 클릭 대신 SSH 명령으로 접속·백업·반영·확인을 진행한다. SSH 설정과 열쇠는 사용자 폴더 `.ssh`에 있고 저장소에 넣지 않는다.
- 웹·통화·바깥 연결은 systemd(서버의 실행 관리 기능)로 관리한다. `sudo dolivectl health`, `doctor`, `logs`로 먼저 확인한다.
- 프로그램 버전과 파일 검사값은 `server/linux/versions.env`에 있다. 필요 없이 판이나 설치 부품을 바꾸지 않는다.
- 운영 서버의 방화벽은 서버의 ufw다. Contabo에는 서버 밖에서 거르는 Contabo Firewall이 있지만 쓰지 않는다(DigitalOcean 클라우드 방화벽도 쓰지 않는다). Contabo에는 옮겨 붙이는 IP, 제어판 경보·자원 그래프, 내려받는 스냅샷이 없다. 자세한 차이는 `docs/2026-12-02_Contabo_이전.md`를 본다.
- Contabo 자원(서버 상태, 스냅샷, 방화벽, 전원)의 조회·변경은 Contabo 공식 CLI `cntb`로 한다. 제어판 조작 안내나 `curl` 직접 호출보다 먼저 쓰고, 쓰기 전에 전역 스킬 `contabo`(`~/.agents/skills/contabo`)를 먼저 읽는다. 비용이 생기거나 되돌리기 어려운 일(`cntb create`·`cancel`·`reinstall`·`upgrade`, 스냅샷 되돌리기, 방화벽 변경, 전원 끄기·다시 켜기)은 사용자 확인을 받은 뒤 한다. 공식 문서는 `https://docs.contabo.com/llms.txt`(문서 목록), API는 `https://api.contabo.com/`이다.
- 설치된 DigitalOcean App Platform 작업 지침은 옛 DigitalOcean 자원 정리용이며 운영 서버 관리용이 아니다. 이 서버를 App Platform이나 컨테이너 방식으로 바꾸지 않는다.

## 안전하게 바꾸는 순서

- 먼저 최신 GitHub 코드와 서버의 현재 코드·설정·참여 상태를 읽는다. 운영 서버의 코드를 강제로 덮어쓰지 않는다.
- 별도 작업 공간에서 합치고 자동 검사와 웹 만들기를 마친 뒤, 사용자에게 합칠 내용을 보여 준다.
- GitHub에 올리기, 실제 배포, 다시 켜기, 방화벽·주소·공유기 변경은 사용자와 합의한 범위에서 진행한다. 점검 중 사용자가 확인을 요구한 단계에서는 확인을 기다린다.
- 배포 전에 백업과 이전 상태로 돌리는 방법을 확인한다. 현재 설치 방식이 맞으면 `sudo dolivectl update`를 쓴다. 방송 중에는 재시작이나 시험용 방을 만드는 `selftest`를 실행하지 않는다.
- 2026-10-14에 깃 기록 없는 설치를 GitHub 코드로 교체했다. 현재 `/opt/dolive`는 Git으로 관리된다. GitHub에 올린 것과 서버에 실행 중인 것을 따로 확인하고, 반영 후 공개 사이트 응답·새 그림·서비스 상태를 확인한다.
- 다른 작업자의 코드 변경, 방송 중인 참여자, 비밀 설정과 방송·운영진 목록을 먼저 확인한다. 단순 형식 차이 때문에 목록을 덮어쓰거나 실제 운영진을 없애지 않는다.
- 서버 목록 조회와 상태 읽기부터 한다. 서버 삭제, 새 유료 자원 만들기, 사양·요금 변경을 이번 코드 반영에 섞지 않는다.
- 실제 방에 확인용으로 들어갔다면 끝나면 반드시 입장 화면으로 나온다.

## 비밀 설정

- 루트 `.env.local`의 `DIGITALOCEAN_API_KEY`는 옛 DigitalOcean 자원(전원을 끈 옛 Droplet 등)을 정리할 때 쓰는 이 컴퓨터의 관리용 키이다. 지금 운영 서버(Contabo)에는 쓰지 않는다. 웹 화면과 VPS 실행 설정에 넣지 않는다.
- doctl(DigitalOcean 공식 관리 명령 도구)은 옛 자원을 정리할 때만 쓴다. doctl은 `DIGITALOCEAN_ACCESS_TOKEN`을 쓰므로 관리 명령을 실행할 때만 메모리에서 이름을 맞춰 전달한다. 키를 명령 인자·출력·기록에 넣지 않는다.
- Contabo API 자격(Client ID, Client Secret, API 사용자, API 비밀번호 네 값)은 Contabo 제어판에서 받는다. 앞의 세 값은 제어판 MY ACCOUNT → Access & Security의 API credentials 칸에 있다. API 비밀번호 칸은 따로 없고, 같은 화면 Password의 `Send link`로 받은 메일에서 정한 비밀번호를 쓴다(2026-12-02 확인: 그 전의 로그인 비밀번호로는 `invalid_grant`가 났다). 이 화면에는 Client Secret이 그대로 보이므로 에이전트가 화면 읽기 도구로 열지 않는다. `cntb config set-credentials`가 이 관리자 컴퓨터의 `~/.cntb.yaml`(권한 600)에 저장한다. 값은 사용자가 `bash ~/.agents/skills/contabo/login.sh`로 직접 넣는다. 에이전트가 제어판 화면에서 값을 읽거나 대신 넣지 않는다. 이 파일과 네 값은 저장소, `.env.local`, 웹 화면, 서버 설정에 넣지 않는다. `cntb config view`는 저장된 비밀값을 화면에 보여 줄 수 있으니 돌리지 않고, 인증 확인은 `cntb get instances`로 한다.
- `.env.local`, 통화 비밀 키, SSH 비밀 열쇠, 운영진·방 비밀번호, 실제 서버 설정은 커밋하지 않는다. 공유기 주소·기기 고유 번호 등 개인 연결 정보도 공개 문서에 넣지 않는다.
- 서버의 `/etc/dolive/dolive.env`, 인증서, 방송·운영진 목록, 모델은 로컬의 옛 설정으로 덮어쓰지 않는다.

## 기능과 확인

- 방장·운영진은 도름스 로그인과 서버의 운영진 목록으로 판단한다. 마스터는 SSH 터널(서버 안으로 이어진 통로)을 통해 localhost로 들어온다. 별도 관리자 웹 화면은 없다.
- 운영진 등록은 입장할 때 입력한 이름, 도름스 닉네임, 도름스 아이디가 아니라 인증된 도름스 고유 번호(id, 숫자와 영어가 섞인 긴 번호)만 기준으로 한다. 서버의 `server/config/staff.txt`만 수정하고 기존 목록을 보존한다. 목록 수정에 서버 재시작은 필요 없고 이미 들어온 사람의 방 권한은 다음 입장부터 적용된다.
- 채팅 기록·사진은 서버 메모리에만 두고 방이 비면 지운다. 웹을 여러 프로세스로 늘리지 않는다.
- 녹화는 PC 방장만 사용하고, 공유 영상과 구석 얼굴을 합쳐 방장이 고른 PC 폴더에 저장한다. 서버에 녹화 파일을 보내지 않는다.
- 코드를 바꾸기 전에 `apps/web/AGENTS.md`와 설치된 Next.js 16 안내를 읽는다. 기존 코드와 기본 기능을 먼저 쓴다.
- 기본 확인은 `npm --prefix apps/web test`, `npm --prefix apps/web run build`이다. Linux 명령을 바꾸면 그쪽 시험도 추가한다. Windows에서 못 한 Linux 전체 실행 시험을 통과했다고 말하지 않는다.
