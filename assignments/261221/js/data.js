// 全站共用数据：飞掠年表、航线图、影像档案、查看器和明信片都从这里读取，保证图形与文字一致
// 日期来源：NASA Science《Voyager Fact Sheet》《Planetary Voyage》、各影像资料页与《Voyager 2 Enters Interstellar Space》
const PROBES = {
  v1: {
    name: "旅行者 1 号",
    short: "1 号",
    launch: "1977-09-05",
    heliopause: { date: "2012-08-25", au: 121.6 },
    // 当前航向的黄道经度与纬度（由赤经赤纬换算的近似值），只用于航线图示意离开方向
    heading: { longitude: 256, latitude: 35 },
  },
  v2: {
    name: "旅行者 2 号",
    short: "2 号",
    launch: "1977-08-20",
    heliopause: { date: "2018-11-05", au: 119 },
    heading: { longitude: 290, latitude: -38 },
  },
};

const PLANETS = {
  earth: { name: "地球", color: "#7fb2ff" },
  jupiter: { name: "木星", color: "#d9b38c", page: "pages/jupiter.html", photo: "PIA00373" },
  saturn: { name: "土星", color: "#e4cf9a", page: "pages/saturn.html", photo: "PIA02274" },
  uranus: { name: "天王星", color: "#9fd8da", page: "pages/uranus.html", photo: "PIA01985" },
  neptune: { name: "海王星", color: "#6f8ff0", page: "pages/neptune.html", photo: "PIA02210" },
};

// 交互 02 的六条记录；closest 为最接近行星的日期
const FLYBYS = [
  { month: "1979-03", closest: "1979-03-05", label: "1979 年 3 月", probe: "v1", planet: "jupiter", planetName: "木星", clue: "木卫一边缘向外升起的喷发羽流", link: "pages/jupiter.html#v1" },
  { month: "1979-07", closest: "1979-07-09", label: "1979 年 7 月", probe: "v2", planet: "jupiter", planetName: "木星", clue: "第二次飞掠如何继续观察卫星与行星环", link: "pages/jupiter.html#v2" },
  { month: "1980-11", closest: "1980-11-12", label: "1980 年 11 月", probe: "v1", planet: "saturn", planetName: "土星", clue: "近距离观测土卫六与后续航向的关系", link: "pages/saturn.html#v1" },
  { month: "1981-08", closest: "1981-08-25", label: "1981 年 8 月", probe: "v2", planet: "saturn", planetName: "土星", clue: "B 环的辐条和通往天王星的航线", link: "pages/saturn.html#v2" },
  { month: "1986-01", closest: "1986-01-24", label: "1986 年 1 月", probe: "v2", planet: "uranus", planetName: "天王星", clue: "明亮背景前的暗环轮廓", link: "pages/uranus.html#v2" },
  { month: "1989-08", closest: "1989-08-25", label: "1989 年 8 月", probe: "v2", planet: "neptune", planetName: "海王星", clue: "大暗斑附近的亮云与随后对海卫一的观测", link: "pages/neptune.html#v2" },
];

// 交互 03 与影像查看器共用；distance 只写资料页给出的数值
const PHOTOS = [
  { date: "1977-09-18", probe: "v1", topic: "earth", subject: "地球与月球同框", file: "images/earth-moon.jpg", width: 565, height: 790,
    alt: "弯月形的地球与更暗的月球", id: "PIA00013", url: "https://science.nasa.gov/photojournal/crescent-earth-and-moon/", credit: "NASA/JPL",
    distance: "距地球约 1166 万千米", process: "三张滤镜图像合成彩色，月球亮度提高到原来的三倍",
    note: "航天器第一次把地球和月球拍进同一张照片，处理时调亮了月球。", page: "pages/earth-moon.html", pageTitle: "同框的地球和月球" },
  { date: "1979-03-04", probe: "v1", topic: "planets", subject: "木卫一的火山羽流", file: "images/io.jpg", width: 325, height: 400,
    alt: "木卫一边缘升起的喷发羽流", id: "PIA00373", url: "https://science.nasa.gov/photojournal/io-volcanic-eruption/", credit: "NASA/JPL",
    distance: "拍摄距离约 49.9 万千米，约在最接近木星前 12 小时", process: "黑白图像",
    note: "轮廓外那团喷泉状的影子，是人类第一次看到地球以外的活火山喷发。", page: "pages/jupiter.html#v1", pageTitle: "木卫一边缘的喷泉" },
  { date: "1981-08-03", probe: "v2", topic: "planets", subject: "土星 B 环的辐条", file: "images/saturn.jpg", width: 408, height: 539,
    alt: "土星 B 环上的暗色辐条", id: "PIA02274", url: "https://science.nasa.gov/photojournal/saturns-b-ring/", credit: "NASA/JPL",
    distance: "拍摄距离约 2200 万千米", process: "黑白图像",
    note: "B 环外半部有几道径向的暗纹，会随环中的颗粒一起绕土星转动。", page: "pages/saturn.html#v2", pageTitle: "从土星分开的两条航线" },
  { date: "1986-01-24", probe: "v2", topic: "planets", subject: "天王星的暗环", file: "images/uranus.jpg", width: 719, height: 386,
    alt: "天王星明亮云层前的细暗环", id: "PIA01985", url: "https://science.nasa.gov/photojournal/rings-of-uranus-2/", credit: "NASA/JPL",
    distance: "距离约 63,300 千米，离最接近天王星还有 27 分钟", process: "广角相机黑白图像，曝光半秒",
    note: "极暗的环挡在明亮云层前面，变成一条条细黑线。", page: "pages/uranus.html#v2", pageTitle: "暗环为什么看得见" },
  { date: "1989-08-14", probe: "v2", topic: "planets", subject: "海王星大暗斑与亮云", file: "images/neptune.jpg", width: 1000, height: 1000,
    alt: "增强对比度的海王星，大暗斑旁有白色细云", id: "PIA02210", url: "https://science.nasa.gov/photojournal/neptune-3/", credit: "NASA/JPL",
    distance: "拍摄距离约 1480 万千米，飞越海王星前 11 天", process: "窄角相机橙、绿、紫三个滤镜图像合成，增强对比度",
    note: "增强对比度的彩色合成图，白色卷云盖在大暗斑的边缘上。", page: "pages/neptune.html#v2", pageTitle: "大暗斑上方的亮云" },
  { date: "1990-02-14", probe: "v1", topic: "earth", subject: "暗淡蓝点", file: "images/pale-blue-dot.jpg", width: 5230, height: 5175,
    alt: "散射光带中的地球亮点", id: "PIA23645", url: "https://science.nasa.gov/resource/voyager-pale-blue-dot-download/", credit: "NASA/JPL-Caltech",
    distance: "距地球约 60 亿千米", process: "2020 年用现代软件重新处理",
    note: "约 60 亿千米外回望，地球是光带中的一个淡蓝色小点。现用版本于 2020 年重新处理。", page: "pages/pale-blue-dot.html", pageTitle: "光带里的地球" },
];
