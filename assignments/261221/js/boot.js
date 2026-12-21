// 首页在 <head> 中同步执行：在首次绘制前标记脚本可用与减少动态，避免三维场景版式先长后短地跳动
document.documentElement.classList.add("js");
if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.documentElement.classList.add("motion-reduce");
}
