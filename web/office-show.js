// The slides on the second screen (web/office-show.html). No file is given: the editor's own
// hand-off between presenter and audience (#pptx-audience) brings the deck and follows the talk.
const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'vendor/office/slides.css'; document.head.prepend(css);
import('./vendor/office/slides.js').then(({ openAudience }) => openAudience(document.getElementById('page')));
