EMOTION IN MOTION — 움직이는 마음, 마음의 움직임

[폴더 구조]
index.html            메인 페이지 (궤도 위 8개 행성)
months/03.html ~ 12.html  월별 페이지 (제목·설명글·안내 문구는 여기서 직접 수정)
css/style.css         모든 페이지 공통 디자인 (페이지 전환 효과 포함)
js/data.js            메인 행성의 월·키워드·색
js/main.js            메인 페이지 3D 궤도, 행성으로 날아 들어가는 전환, 메인의 소리
js/planets.js         메인 궤도 위 여덟 행성의 형태
js/stage.js           월 페이지 공통 무대(카메라·마우스·클릭·R 키 재시작)
js/transition.js      페이지 사이를 넘나드는 전환(빨려 들어가듯 확대 → 다음 장면의 색)
js/sound.js           파일 없이 만드는 소리(Web Audio), 소리 켜기/끄기 버튼
js/months/03.js ~ 12.js   월별 아트워크와 그 달의 소리
favicon.svg, og.jpg   브라우저 탭 아이콘, 링크 공유 썸네일

[미리보기]
폴더를 더블클릭으로 열면 보안 정책 때문에 3D가 안 나옵니다.
VS Code의 Live Server 확장으로 index.html을 열거나, Netlify에 올려서 확인하세요.
월 페이지 주소 뒤에 ?at=7 을 붙이면 7초 뒤 장면부터 볼 수 있습니다.
월 페이지에서 R 키를 누르면 처음부터 다시 볼 수 있습니다.
소리는 첫 클릭 때 켜지며, 오른쪽 위 버튼으로 끄고 켤 수 있습니다.

[배포]
GitHub 저장소와 연결된 Netlify가 자동으로 배포합니다.
(수동 배포: Netlify > Add new site > Deploy manually > 이 폴더를 통째로 끌어다 놓기)
