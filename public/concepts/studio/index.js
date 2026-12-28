// Opens a drawing in a window the size of a phone; on a phone it simply opens.
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-phone]"); if (!b) return;
  if (innerWidth < 700) location.href = b.dataset.phone; else window.open(b.dataset.phone, "phone", "width=390,height=844,menubar=no,toolbar=no,location=no");
});
