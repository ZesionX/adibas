// Single source of truth for the catalog: the seed, the facet query and the
// client filter sidebar (via GET /api/catalog/config) all read from here.
// All prices are integers in paise (₹1 = 100 paise).

const r = (rupees) => rupees * 100;

// weight: share of the 50k seeded products (relative). The top 3 brands in each
// list get ~60% of that category's products in the seed, so filter selectivity
// varies the way it does in a real store.
// price: seed range in rupees. priceBoundaries: facet bucket edges in paise
// ($bucket boundaries: each bucket is [lower, upper)).
// rating: mean rating used by the seed for that category.
// sizes: optional attribute values for categories where size makes sense.
export const CATEGORIES = [
  {
    slug: 'laptops',
    name: 'Laptops',
    noun: 'Laptop',
    weight: 14,
    brands: ['Dell', 'HP', 'Lenovo', 'Asus', 'Acer', 'Apple', 'MSI', 'Samsung'],
    price: [25000, 250000],
    priceBoundaries: [0, r(40000), r(60000), r(90000), r(150000), r(100000000)],
    rating: 4.1,
  },
  {
    slug: 'smartphones',
    name: 'Smartphones',
    noun: 'Smartphone',
    weight: 12,
    brands: [
      'Samsung',
      'Xiaomi',
      'Apple',
      'OnePlus',
      'Vivo',
      'Oppo',
      'Realme',
      'Motorola',
      'Google',
    ],
    price: [8000, 160000],
    priceBoundaries: [0, r(15000), r(30000), r(60000), r(100000), r(100000000)],
    rating: 4.2,
  },
  {
    slug: 'headphones',
    name: 'Headphones',
    noun: 'Headphones',
    weight: 9,
    brands: ['boAt', 'Sony', 'JBL', 'Bose', 'Sennheiser', 'Skullcandy', 'Noise'],
    price: [700, 35000],
    priceBoundaries: [0, r(2000), r(5000), r(10000), r(20000), r(100000000)],
    rating: 3.9,
  },
  {
    slug: 'televisions',
    name: 'Televisions',
    noun: 'Smart TV',
    weight: 6,
    brands: ['Samsung', 'LG', 'Sony', 'Mi', 'TCL', 'OnePlus', 'Panasonic'],
    price: [12000, 300000],
    priceBoundaries: [0, r(25000), r(50000), r(100000), r(200000), r(100000000)],
    rating: 4.0,
  },
  {
    slug: 'cameras',
    name: 'Cameras',
    noun: 'Camera',
    weight: 4,
    brands: ['Canon', 'Nikon', 'Sony', 'Fujifilm', 'Panasonic', 'GoPro'],
    price: [15000, 350000],
    priceBoundaries: [0, r(40000), r(80000), r(150000), r(250000), r(100000000)],
    rating: 4.3,
  },
  {
    slug: 'smartwatches',
    name: 'Smartwatches',
    noun: 'Smartwatch',
    weight: 7,
    brands: ['Noise', 'boAt', 'Fire-Boltt', 'Apple', 'Samsung', 'Amazfit', 'Fossil', 'Garmin'],
    price: [1200, 90000],
    priceBoundaries: [0, r(3000), r(8000), r(20000), r(45000), r(100000000)],
    rating: 3.8,
  },
  {
    slug: 'mens-clothing',
    name: "Men's Clothing",
    noun: 'Shirt',
    weight: 11,
    brands: [
      'Allen Solly',
      'Peter England',
      'Levis',
      'Van Heusen',
      'Roadster',
      'HRX',
      'Jack & Jones',
      'U.S. Polo Assn.',
      'Puma',
      'Arrow',
    ],
    price: [400, 6000],
    priceBoundaries: [0, r(800), r(1500), r(2500), r(4000), r(100000000)],
    rating: 4.0,
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
  },
  {
    slug: 'womens-clothing',
    name: "Women's Clothing",
    noun: 'Kurta',
    weight: 11,
    brands: ['Biba', 'W', 'Libas', 'AND', 'Only', 'Vero Moda', 'Global Desi', 'Fabindia'],
    price: [400, 8000],
    priceBoundaries: [0, r(1000), r(2000), r(3500), r(5500), r(100000000)],
    rating: 4.1,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
  },
  {
    slug: 'footwear',
    name: 'Footwear',
    noun: 'Shoes',
    weight: 9,
    brands: [
      'Nike',
      'Adidas',
      'Puma',
      'Bata',
      'Campus',
      'Skechers',
      'Red Tape',
      'Woodland',
      'Reebok',
    ],
    price: [600, 15000],
    priceBoundaries: [0, r(1500), r(3000), r(6000), r(10000), r(100000000)],
    rating: 4.0,
    sizes: ['6', '7', '8', '9', '10', '11'],
  },
  {
    slug: 'home-kitchen',
    name: 'Home & Kitchen',
    noun: 'Cookware Set',
    weight: 8,
    brands: ['Prestige', 'Pigeon', 'Hawkins', 'Milton', 'Borosil', 'Philips', 'Bajaj'],
    price: [300, 20000],
    priceBoundaries: [0, r(1000), r(2500), r(5000), r(10000), r(100000000)],
    rating: 4.2,
  },
  {
    slug: 'books',
    name: 'Books',
    noun: 'Book',
    weight: 5,
    brands: ['Penguin', 'HarperCollins', 'Rupa', 'Scholastic', 'Bloomsbury', 'Hachette'],
    price: [150, 2500],
    priceBoundaries: [0, r(300), r(500), r(800), r(1500), r(100000000)],
    rating: 4.4,
  },
  {
    slug: 'sports-fitness',
    name: 'Sports & Fitness',
    noun: 'Fitness Kit',
    weight: 4,
    brands: ['Decathlon', 'Nivia', 'Cosco', 'Yonex', 'SG', 'Boldfit', 'Strauss'],
    price: [250, 25000],
    priceBoundaries: [0, r(1000), r(3000), r(7000), r(15000), r(100000000)],
    rating: 3.9,
  },
];

const bySlug = new Map(CATEGORIES.map((c) => [c.slug, c]));

export const CATEGORY_SLUGS = CATEGORIES.map((c) => c.slug);

export function getCategory(slug) {
  return bySlug.get(slug);
}

export function brandsFor(slug) {
  return bySlug.get(slug)?.brands ?? [];
}

export function priceBoundaries(slug) {
  return bySlug.get(slug)?.priceBoundaries ?? [0];
}

// Shape sent to the client: no seed-only fields.
export function publicCatalogConfig() {
  return {
    categories: CATEGORIES.map(({ slug, name, brands, priceBoundaries: b }) => ({
      slug,
      name,
      brands,
      priceBoundaries: b,
    })),
  };
}
