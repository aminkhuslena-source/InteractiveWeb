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
export const ui = {
  mn:{ enter:'Дотогш орох', exit:'Гарах', hint:'W A S D товчоор алхана. Чирж эргэн тойрноо харна.', walkHere:'Энэ давхарт алхах', floor:n=>`${n}-р давхар`, loading:'Барилгыг ачаалж байна…', loadingFloor:'Давхрыг ачаалж байна…', fail:'3D загварыг ачаалж чадсангүй. Хуудсаа дахин ачаална уу.', noGl:'Энэ хөтөч 3D дүрслэл дэмжихгүй байна.' },
  en:{ enter:'Walk inside', exit:'Leave', hint:'Walk with W A S D. Drag to look around.', walkHere:'Walk this floor', floor:n=>`Floor ${n}`, loading:'Loading the building…', loadingFloor:'Loading the floor…', fail:'The 3D model did not load. Reload the page to try again.', noGl:'This browser cannot show 3D.' } };
