EMOTION IN MOTION — 움직이는 마음, 마음의 움직임

[폴더 구조]
index.html            메인 페이지 (궤도 위 8개 행성)
css/style.css         모든 페이지 공통 디자인
js/data.js            메인 행성의 월·키워드·색
js/main.js            메인 페이지 3D 궤도
js/planets.js         메인 궤도 위 여덟 행성의 형태
js/stage.js           월 페이지 공통 무대(카메라·마우스·클릭 재시작)
js/months/03.js       3월 아트워크 (월마다 하나씩 추가)
js/months/placeholder.js  아직 만들지 않은 달의 임시 화면
months/03.html ~ 12.html  월별 페이지 (제목·설명글은 여기서 직접 수정)

[미리보기]
폴더를 더블클릭으로 열면 보안 정책 때문에 3D가 안 나옵니다.
VS Code의 Live Server 확장으로 index.html을 열거나, Netlify에 올려서 확인하세요.
월 페이지 주소 뒤에 ?at=7 을 붙이면 7초 뒤 장면부터 볼 수 있습니다.
월 페이지에서 R 키를 누르면 처음부터 다시 볼 수 있습니다.

[배포]
Netlify > Add new site > Deploy manually > 이 폴더를 통째로 끌어다 놓기
