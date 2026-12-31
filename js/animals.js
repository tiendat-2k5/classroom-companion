export const RARITIES = [
  { id: 'common', label: 'Common', color: '#aab6c8', chance: 41, shards: 1 },
  { id: 'uncommon', label: 'Uncommon', color: '#56c7a5', chance: 26, shards: 2 },
  { id: 'rare', label: 'Rare', color: '#63a9ff', chance: 15, shards: 3 },
  { id: 'epic', label: 'Epic', color: '#b98aff', chance: 10, shards: 5 },
  { id: 'legendary', label: 'Legendary', color: '#ffc857', chance: 6, shards: 8 },
  { id: 'mythic', label: 'Mythic', color: '#ff7cba', chance: 2, shards: 12 }
];

const names = [
  ['Fire Fox', 'Cloud Bunny', 'Honey Bear', 'Fluffy Hedgehog', 'Acorn Squirrel'],
  ['Red Panda', 'Happy Otter', 'Bearcat', 'Star Deer', 'Little Snow Leopard'],
  ['Red Dragon', 'Baby Phoenix', 'Crystal Wolf', 'Moon Cat', 'Griffin'],
  ['Thunder Tiger', 'Azure Dragon', 'Crystal Snow Owl', 'Cherry Blossom Nine-Tailed Fox', 'Golden Armored Pangolin'],
  ['Golden Qilin', 'Celestial White Wolf', 'Rainbow Phoenix', 'Cosmic Whale Dragon', 'Radiant Spirit Deer'],
  ['Galactic Serpent Dragon', 'Crowned Griffin', 'Darkflame Phoenix', 'Nebula Qilin', 'Moonlake Guardian']
];
const descriptions = [
  ['Nhanh nhẹn và luôn tò mò về thế giới.', 'Nhẹ nhàng, tốt bụng và mang lại may mắn.', 'Thích chia sẻ mật ngọt với bạn bè.', 'Kiên trì, chăm chỉ và không ngại thử thách.', 'Luôn chuẩn bị một kế hoạch thật thông minh.'],
  ['Tự tin, thân thiện và rất biết quan tâm.', 'Vui vẻ, thích giúp đỡ mọi người.', 'Tinh mắt, nhanh trí và khéo léo.', 'Dịu dàng, bình tĩnh và rất tinh anh.', 'Dũng cảm, độc lập và có trái tim ấm áp.'],
  ['Can đảm, thích khám phá những điều mới.', 'Mỗi lần vấp ngã là một lần tỏa sáng.', 'Bình tĩnh và có ý chí bền bỉ.', 'Lặng lẽ quan sát rồi mới hành động.', 'Kết hợp sức mạnh và trí tuệ để bảo vệ bạn bè.'],
  ['Mang tia chớp trong bước chân và sự quyết đoán.', 'Linh hoạt, uyển chuyển và có tinh thần lãnh đạo.', 'Nhìn thấu vấn đề bằng sự tập trung.', 'Sở hữu chín chiếc đuôi và trái tim nhân hậu.', 'Kiên cường, vững vàng trước mọi thử thách.'],
  ['Tỏa sáng bằng lòng tốt và sự chính trực.', 'Canh giữ bầu trời bằng trí tuệ và lòng dũng cảm.', 'Mang sắc màu hy vọng đến mọi vùng đất.', 'Du hành qua những đại dương của vũ trụ.', 'Lan tỏa ánh sáng và bảo vệ những người yếu thế.'],
  ['Sức mạnh ngân hà hội tụ trong một linh thú.', 'Vị vua công minh của vùng đất trên mây.', 'Ngọn lửa đen tượng trưng cho ý chí bất khuất.', 'Sinh ra từ những vì sao và phép màu.', 'Người bảo hộ bí ẩn của ánh trăng và bình yên.']
];

// Khai báo media riêng tại đây. image: null nghĩa là con thú chỉ dùng WebM.
const ANIMAL_MEDIA = {
  // 'animal-02': { image: './assets/animals/animal_02.webp', video: './assets/animals/animal_02.webm' }
  'animal-24': { image: null, video: './assets/animals/animal_24.webm' },
  'animal-25': { image: null, video: './assets/animals/animal_25.webm' },
  'animal-27': { image: null, video: './assets/animals/animal_27.webm' },
  'animal-28': { image: null, video: './assets/animals/animal_28.webm' },
  'animal-29': { image: null, video: './assets/animals/animal_29.webm' },
  'animal-26': { image: null, video: './assets/animals/animal_26.webm' },
  'animal-30': { image: null, video: './assets/animals/animal_30.webm' },
};

const BASE_ANIMALS = names.flatMap((row, r) => row.map((name, c) => {
  const id = `animal-${String(r * 5 + c + 1).padStart(2, '0')}`;
  const media = ANIMAL_MEDIA[id] || {};
  return {
  id,
  name,
  rarity: RARITIES[r].id,
  rarityLabel: RARITIES[r].label,
  rarityColor: RARITIES[r].color,
  stage: r + 1,
  description: descriptions[r][c],
  image: media.image === null ? null : (media.image || `./assets/animals/animal_${String(r * 5 + c + 1).padStart(2, '0')}.webp`),
  video: media.video || null
  };
}));

// Add new creatures here. Add the matching image under assets/animals/ and append one object.
const EXTRA_ANIMALS = [
  // Example chỉ có WebM: { id: 'animal-31', name: 'Tên thú mới', rarity: 'mythic', rarityLabel: 'Thần thoại', rarityColor: '#ff7cba', stage: 6, description: 'Một câu mô tả ngắn.', image: null, video: './assets/animals/animal_31.webm' }
];

export const ANIMALS = [...BASE_ANIMALS, ...EXTRA_ANIMALS];

export function getAnimal(id) {
  return ANIMALS.find(a => a.id === id) || null;
}

export function rollAnimal({ premiumPity = 0, suppressSoftPity = false } = {}) {
  const pity = Math.max(0, Number(premiumPity) || 0);
  if (pity >= 9) {
    return { animal: pickWeighted({ epic: 55, legendary: 33, mythic: 12 }), guaranteed: true };
  }

  const softBonus = suppressSoftPity ? 0 : Math.max(0, pity - 3) * 12;
  const advancedChance = Math.min(100, 18 + softBonus);
  const scale = (100 - advancedChance) / 82;
  const chances = {
    common: 41 * scale,
    uncommon: 26 * scale,
    rare: 15 * scale,
    epic: 10 + softBonus * (8 / 12),
    legendary: 6 + softBonus * (3 / 12),
    mythic: 2 + softBonus * (1 / 12)
  };
  return { animal: pickWeighted(chances), guaranteed: false };
}

function pickWeighted(chances) {
  const roll = Math.random() * 100;
  let sum = 0;
  for (const tier of RARITIES) {
    sum += chances[tier.id] || 0;
    if (roll < sum) return pickFromRarity(tier.id);
  }
  return pickFromRarity(RARITIES[RARITIES.length - 1].id);
}

function pickFromRarity(rarity) {
  const choices = ANIMALS.filter(a => a.rarity === rarity);
  return choices[Math.floor(Math.random() * choices.length)];
}
