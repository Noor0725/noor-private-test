import {chapterPreviews} from './chapter-previews.js';

// Both readers use the project photograph while the full-resolution image decodes.
export function projectPhotoURL(image){
 if(!image)return '';
 const url=image.dataset.chapterSrc||image.currentSrc||image.src;
 if(!url)return '';
 if(image.complete&&image.naturalWidth&&(!image.dataset.chapterSrc||image.getAttribute('src')===image.dataset.chapterSrc))return image.currentSrc||image.src;
 const key=new URL(url,image.ownerDocument.baseURI).pathname.replace(/^\/assets\/(?:v-[a-f\d]+\/)?/,'');
 const preview=chapterPreviews[key];
 return preview?'data:image/webp;base64,'+preview[2]:image.currentSrc||image.src;
}
