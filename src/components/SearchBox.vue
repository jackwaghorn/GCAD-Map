<script setup>
import { ref, computed, watch } from 'vue'

const props = defineProps({ groups: { type: Array, default: () => [] } })
const emit = defineEmits(['select'])

const input = ref(null)
const query = ref('')
const focused = ref(false)
const active = ref(0)

const expanded = computed(() => focused.value || query.value.length > 0)

const norm = s => String(s || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

const index = computed(() =>
  props.groups.map(g => ({
    group: g,
    name: norm(g.name),
    countries: [...new Set(g.offices.map(o => o.country).filter(Boolean))],
    orgs: g.offices.map(o => o.organisationName).filter(Boolean),
  }))
)

const MAX = 6
const suggestions = computed(() => {
  const q = norm(query.value)
  if (!q) return []
  const hits = []
  for (const e of index.value) {
    let score = -1, hint = ''
    if (e.name.startsWith(q)) score = 0
    else if (e.name.split(/[\s,-]+/).some(w => w.startsWith(q))) score = 1
    else if (e.name.includes(q)) score = 2
    else {
      const c = e.countries.find(c => norm(c).startsWith(q))
      if (c) { score = 3; hint = c }
      else {
        const o = e.orgs.find(o => norm(o).includes(q))
        if (o) { score = 4; hint = o }
      }
    }
    if (score >= 0) hits.push({ group: e.group, score, hint })
  }
  return hits
    .sort((a, b) => a.score - b.score || a.group.name.localeCompare(b.group.name))
    .slice(0, MAX)
})
watch(suggestions, () => (active.value = 0))

function choose(s) {
  if (!s) return
  query.value = ''
  input.value?.blur()
  emit('select', s.group)
}

function onKey(e) {
  const n = suggestions.value.length
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); active.value = (active.value + 1) % n }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); active.value = (active.value - 1 + n) % n }
  else if (e.key === 'Enter') { e.preventDefault(); choose(suggestions.value[active.value]) }
  else if (e.key === 'Escape') { e.stopPropagation(); query.value = ''; input.value?.blur() }
}
</script>

<template>
  <div class="nmg-search" :class="{ 'is-open': expanded }">
    <input
      ref="input"
      v-model="query"
      type="text"
      class="nmg-input"
      placeholder="Search..."
      autocomplete="off"
      spellcheck="false"
      role="combobox"
      aria-label="Search cities, countries or organisations"
      aria-autocomplete="list"
      aria-controls="nmg-suggestions"
      :aria-expanded="suggestions.length > 0"
      :aria-activedescendant="suggestions.length ? `nmg-sugg-${active}` : undefined"
      @focus="focused = true"
      @blur="focused = false"
      @keydown="onKey"
    />

    <div class="nmg-list-wrap" :class="{ 'has-items': suggestions.length && expanded }">
      <ul id="nmg-suggestions" class="nmg-list" :class="[suggestions.length && expanded ? '' : 'nm:p-0!']" role="listbox">
        <li
          v-for="(s, i) in suggestions"
          :id="`nmg-sugg-${i}`"
          :key="s.group.id"
          role="option"
          :aria-selected="i === active"
          class="nmg-option"
          :class="{ 'is-active': i === active }"
          @mousedown.prevent="choose(s)"
          @mouseenter="active = i"
        >
          {{ s.group.name }}<span v-if="s.hint" class="nmg-hint">{{ s.hint }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.nmg-search {
  box-sizing: border-box;
  width: 14rem;
  max-width: 100%;
  border: 1px solid rgb(255 255 255 / 0.85);
  background: var(--nm-color-ink);
  pointer-events: auto;
  transition: width 0.55s cubic-bezier(0.16, 1, 0.3, 1), border-color 0.2s;
}
.nmg-search.is-open { width: 100%; border-color: var(--nm-color-paper); }

.nmg-input {
  all: unset;
  box-sizing: border-box;
  display: block;
  width: 100%;
  height: 2.75rem;
  padding: 0 1rem;
  font-family: inherit;
  font-size: 14px;
  letter-spacing: 1px;
  color: var(--nm-color-paper);
  cursor: text;
}
.nmg-input::placeholder {
  color: rgb(255 255 255 / 0.55);
  text-transform: uppercase;
  letter-spacing: 1px;
  font-size: 14px;
  transition: color 0.2s;
}
.nmg-search.is-open .nmg-input::placeholder { color: var(--nm-color-paper); }

.nmg-list-wrap {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}
.nmg-list-wrap.has-items { grid-template-rows: 1fr; }

.nmg-list {
  min-height: 0;
  max-height: 16rem;
  overflow-y: auto;
  margin: 0;
  padding: 0 0 0.5rem;
  list-style: none;
}
.nmg-option {
  padding: 0.45rem 1rem;
  font-size: 14px;
  letter-spacing: 1px;
  color: rgb(255 255 255 / 0.4);
  cursor: pointer;
  transition: color 0.15s;
}
.nmg-option.is-active { color: var(--nm-color-paper); }
.nmg-hint {
  margin-left: 0.6em;
  font-size: 13px;
  opacity: 0.7;
}

@media (prefers-reduced-motion: reduce) {
  .nmg-search, .nmg-list-wrap { transition: none; }
}
</style>
