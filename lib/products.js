/** Páginas do site. Para criar um curso novo: copie uma pasta de curso e adicione aqui.
 *  kind: 'site' (página principal), 'course' (curso com formulário e checkout), 'group' (página que leva a um grupo de WhatsApp). */
export const PRODUCTS = {
  instituto: {
    id: 'instituto', name: 'Instituto Cris Prado', path: '/', kind: 'site',
    defaults: {}
  },
  'start-lips': {
    id: 'start-lips', name: 'Start Lips', path: '/start-lips/', kind: 'course', category: 'Curso online',
    defaults: { price: '147', promo_text: '' }
  },
  'transforme-faces-com-fios': {
    id: 'transforme-faces-com-fios', name: 'Transforme Faces com Fios', path: '/transforme-faces-com-fios/', kind: 'course', category: 'Formação',
    defaults: { price: '', promo_text: '' }
  },
  'desafio-faces-com-fios': {
    id: 'desafio-faces-com-fios', name: 'Desafio Transforme Faces com Fios', path: '/desafio-faces-com-fios/', kind: 'course', category: 'Evento',
    // preço e link padrão; dá para trocar no painel (Configurações) sem mexer no código
    defaults: { price: '47', checkout_url: 'https://pay.hub.la/9UtD4redKfdSkWxyVHa9', promo_text: '' }
  }
};

export const COURSES = Object.values(PRODUCTS).filter((p) => p.kind === 'course');

export function getProduct(id) {
  return Object.prototype.hasOwnProperty.call(PRODUCTS, id) ? PRODUCTS[id] : null;
}
