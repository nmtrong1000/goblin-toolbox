/* The size is known before the image is shown, so the image area does not grow while it loads. */
export async function measureImage(src: string) {
  const image = new Image();
  image.src = src;
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
  });
  return { width: image.naturalWidth, height: image.naturalHeight };
}
