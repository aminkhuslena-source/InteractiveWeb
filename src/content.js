// All text lives here. floor = where the building is cut; walk = floor the button opens.
export const chapters = [
  { id:'top', mn:{ h:'NC Tower', p:'Улаанбаатар, Энх тайваны өргөн чөлөөний дэргэд. Доош гүйлгэхэд барилга давхар давхраараа босно.' },
    en:{ h:'NC Tower', p:'Beside Peace Avenue, Ulaanbaatar. Scroll, and the building rises floor by floor.' } },
  { id:'street', walk:1, mn:{ h:'Гудамжнаас', p:'Шилэн хананы цаана лобби, дэлгүүр, автомашины үзэсгэлэнгийн танхим.' },
    en:{ h:'From the street', p:'Behind the glass wall: a lobby, shops and a car showroom.' } },
  { id:'shops', floor:2, walk:2, mn:{ h:'Дэлгүүрүүд', p:'Нэгдүгээр давхраас урсдаг шатаар шууд гарна. Дэлгүүрүүд төв цөмийг тойрон байрлана.' },
    en:{ h:'The shops', p:'Escalators come straight up from the lobby. The shops wrap around the central core.' } },
  { id:'terrace', floor:5, walk:5, mn:{ h:'Ресторан, террас', p:'Тавдугаар давхрыг шилэн хашлагатай террас бүтэн тойрно.' },
    en:{ h:'Restaurant and terrace', p:'A glass-railed terrace runs all the way around the fifth floor.' } },
  { id:'offices', floor:6, walk:6, mn:{ h:'Оффис', p:'Ажлын байрууд цонхоо дагаж, хурлын өрөөнүүд төв хэсэгтээ байрлана.' },
    en:{ h:'The offices', p:'Desks sit along the windows. Meeting rooms stay near the core.' } },
  { id:'sky', floor:17, walk:17, mn:{ h:'62 метрийн өндөрт', p:'Арван долдугаар давхарт хоёр дахь ресторан, хоёр дахь террас.' },
    en:{ h:'62 metres up', p:'On the seventeenth floor, a second restaurant and a second terrace.' } },
  { id:'inside', walk:1, mn:{ h:'Одоо өөрөө алхаад үзээрэй', p:'Таван давхар нээлттэй. Хаанаас эхлэхээ сонгоорой.' },
    en:{ h:'Now walk it yourself', p:'Five floors are open. Choose where to start.' } },
];
export const places = {
  1:{ mn:'Лобби, дэлгүүр', en:'Lobby and shops' }, 2:{ mn:'Дэлгүүрүүд', en:'Shops' }, 5:{ mn:'Ресторан, террас', en:'Restaurant and terrace' },
  6:{ mn:'Оффис', en:'Offices' }, 17:{ mn:'Дээд ресторан', en:'Upper restaurant' } };
export const shots = {
  avenue:{ mn:'Хойд талаас, өглөө', en:'From the north, morning' }, evening:{ mn:'Хойд талаас, орой', en:'From the north, evening' }, street:{ mn:'Гудамжнаас', en:'From the street' }, restaurant:{ mn:'Ресторан, 5-р давхар', en:'Restaurant, floor 5' },
  office:{ mn:'Оффис, 6-р давхар', en:'Offices, floor 6' }, sky:{ mn:'Дээд ресторан, 17-р давхар', en:'Upper restaurant, floor 17' }, above:{ mn:'6-р давхар, дээрээс', en:'Floor 6 from above' } };
export const ui = {
  mn:{ ride:'Машинаар тойрох', views:'Үзэх горим', v_story:'Барилга', v_plan:'Дээрээс', v_walk:'Алхах', v_drive:'Жолоодох', rideAuto:'Автомат жолоо', rideFront:'Урд суудал', night:'Шөнө', kmh:'км/ц', driveHint:'W A S D товчоор жолоодно. Чирж эргэн тойрноо харна.', driveTouch:'Товчоор жолоодно. Чирж эргэн тойрноо харна.', driveKeys:['Зүүн', 'Баруун', 'Тоормос, ухрах', 'Хурдлах'], ask:'Асуух', askTitle:'Барилгаас асуух', askField:'Асуултаа бичнэ үү', askGo:'Асуух', close:'Хаах', whole:'Бүх барилга', askFrom:'Revit загвараас тоолсон, 2026 оны 12-р сар.', askEx:['6-р давхарт хэдэн хаалга байна?','Хэдэн лифт байна вэ?','Хана юугаар хийсэн бэ?','5-р давхарт хэдэн сандал байна?'], angled:'Өнцгөөс харах', north:'Х', up:'Дээд давхар', down:'Доод давхар', planHint:'Чирж эргүүлнэ. Гүйлгэж томруулна. Сумаар давхар солино.', planTouch:'Чирж эргүүлнэ. Хоёр хуруугаар томруулж, зөөнө.', hint:'W A S D товчоор алхана. Чирж эргэн тойрноо харна.', walkHere:'Энэ давхарт алхах', floor:n=>`${n}-р давхар`, loading:'Барилгыг ачаалж байна…', loadingRide:'Машин бэлдэж байна…', loadingFloor:'Давхрыг ачаалж байна…', fail:'3D загварыг ачаалж чадсангүй. Хуудсаа дахин ачаална уу.', noGl:'Энэ хөтөч 3D дүрслэл дэмжихгүй байна.' },
  en:{ ride:'Drive around', views:'Views', v_story:'Building', v_plan:'From above', v_walk:'Walk', v_drive:'Drive', rideAuto:'Auto drive', rideFront:'Front seat', night:'Night', kmh:'km/h', driveHint:'Drive with W A S D. Drag to look around.', driveTouch:'Drive with the buttons. Drag to look around.', driveKeys:['Left', 'Right', 'Brake, reverse', 'Go'], ask:'Ask', askTitle:'Ask about the building', askField:'Type your question', askGo:'Ask', close:'Close', whole:'Whole building', askFrom:'Counted from the Revit model, December 2026.', askEx:['How many doors on floor 6?','How many lifts are there?','What are the walls made of?','How many chairs on floor 5?'], angled:'Angled view', north:'N', up:'Floor up', down:'Floor down', planHint:'Drag to turn. Scroll to zoom. Arrows change floor.', planTouch:'Drag to turn. Use two fingers to zoom and move.', hint:'Walk with W A S D. Drag to look around.', walkHere:'Walk this floor', floor:n=>`Floor ${n}`, loading:'Loading the building…', loadingFloor:'Loading the floor…', loadingRide:'Starting the car…', fail:'The 3D model did not load. Reload the page to try again.', noGl:'This browser cannot show 3D.' } };
