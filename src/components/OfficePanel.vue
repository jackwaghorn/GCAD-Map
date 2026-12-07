<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from "vue";

const props = defineProps({ group: { type: Object, required: true } });
defineEmits(["close", "prev", "next"]);

const tab = ref(0);
watch(
  () => props.group.id,
  () => (tab.value = 0)
);

const body = ref(null);
const moreBelow = ref(false);
const checkOverflow = () => {
  const el = body.value;
  if (el) moreBelow.value = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
};
let ro;
onMounted(() => {
  ro = new ResizeObserver(checkOverflow);
  ro.observe(body.value);
  checkOverflow();
});
onBeforeUnmount(() => ro?.disconnect());
watch([() => props.group.id, tab], () => {
  if (body.value) body.value.scrollTop = 0;
  setTimeout(checkOverflow, 450);
});

const office = computed(() => props.group.offices[tab.value] || props.group.offices[0]);

const location = computed(() => {
  const o = props.group.offices[0];
  const city = o.city && o.city !== "Nationwide" ? props.group.name : "";
  return [city, o.country, o.continent].filter(Boolean).join(", ");
});

const titleCase = (s) =>
  (s || "")
    .replace(/^business-sector$/i, "business sector")
    .replace(/(^|[\s(-])([a-z])/g, (m, pre, c) => pre + c.toUpperCase());

const rows = computed(() => {
  const o = office.value;
  return [
    { label: "Organisation Name", value: o.organisationName },
    { label: "Organisation Type", value: titleCase(o.organisationType) },
    { label: "Year Founded", value: o.yearFounded },
    { label: "Contact Person", value: o.contactPerson },
    { label: "Position Title", value: o.positionTitle },
    { label: "Active as of 2026", value: o.active2026 ? "Active" : "Not-active" },
  ].filter((r) => r.value);
});
</script>

<template>
  <div class="nmg-panel nm:px-2 nm:md:px-0" :aria-label="`Night mayor offices in ${location}`" role="region">
    <div class="nmg-head nmg-row" style="--i: 0">
      <Transition name="nmg-fade" mode="out-in">
        <h3 :key="group.id" class="nmg-location">
          <span class="nmg-dot" :class="{ 'is-inactive': !group.offices.some(o => o.active2026) }" aria-hidden="true" />{{ location }}
        </h3>
      </Transition>
      <button
        type="button"
        class="nmg-icon-btn nm:text-2xl nm:hover:text-accent"
        aria-label="Back to search"
        title="Back to search"
        @click="$emit('close')"
      >
        <svg
          class="nm:w-5"
          viewBox="0 0 22 18"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M9.36 0.42C9.06901 1.57283 8.53716 2.65096 7.79946 3.58343C7.06176 4.51589 6.13494 5.28155 5.08 5.83H15.67C17.2772 5.83 18.8186 6.46846 19.9551 7.60493C21.0915 8.7414 21.73 10.2828 21.73 11.89C21.73 13.4972 21.0915 15.0386 19.9551 16.1751C18.8186 17.3115 17.2772 17.95 15.67 17.95H13V16.5H15.67C16.8542 16.4448 17.9716 15.9355 18.7901 15.078C19.6087 14.2204 20.0653 13.0805 20.0653 11.895C20.0653 10.7095 19.6087 9.56959 18.7901 8.71203C17.9716 7.85447 16.8542 7.3452 15.67 7.29H5.29C6.32011 7.85297 7.21907 8.62805 7.92755 9.56407C8.63602 10.5001 9.13788 11.5757 9.4 12.72L8 13.15C6.76 8 1.56 7.36 0.29 7.29H0V5.82C0.3 5.82 6.53 5.55 8 0L9.36 0.42Z"
            fill="currentColor"
          />
        </svg>
      </button>
    </div>

    <div
      ref="body"
      class="nmg-body"
      :class="{ 'more-below': moreBelow }"
      @scroll.passive="checkOverflow"
    >
      <Transition name="nmg-fade" mode="out-in">
        <div :key="group.id">
          <div
            v-if="group.offices.length > 1"
            class="nmg-grid nmg-row nmg-tabs-row"
            style="--i: 1"
          >
            <span class="nmg-label">Offices</span>
            <div
              class="nmg-tabs"
              role="tablist"
              :aria-label="`${group.offices.length} offices`"
            >
              <button
                v-for="(o, i) in group.offices"
                :key="o.id"
                type="button"
                role="tab"
                :aria-selected="i === tab"
                :title="o.organisationName"
                class="nmg-tab"
                :class="{ 'is-current': i === tab }"
                @click="tab = i"
              >
                {{ i + 1 }}
              </button>
            </div>
          </div>

          <Transition name="nmg-fade" mode="out-in">
            <dl :key="office.id" class="nmg-grid nmg-dl">
              <template v-for="(r, i) in rows" :key="r.label">
                <dt class="nmg-label nmg-row" :style="{ '--i': i + 2 }">{{ r.label }}</dt>
                <dd class="nmg-value nmg-row" :style="{ '--i': i + 2 }">{{ r.value }}</dd>
              </template>
            </dl>
          </Transition>
        </div>
      </Transition>
    </div>

    <div class="nmg-nav nmg-row" :style="{ '--i': 9 }">
      <button
        type="button"
        class="nmg-nav-btn nm:text-white nm:hover:text-accent"
        aria-label="Previous city"
        @click="$emit('prev')"
      >
        <svg
          class="nm:w-5"
          viewBox="0 0 18 18"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M5.29213 9.72957L18.0028 9.72958L18.0028 8.27042L5.08033 8.27042C7.42705 6.9841 9.70882 4.56162 9.70882 -7.25085e-07L8.25447 -8.52228e-07C8.25447 7.91626 0.336055 8.25059 8.5133e-07 8.26192L8.46128e-07 8.32142L7.23023e-07 9.72957L0.288047 9.72957C1.73392 9.81174 8.27424 10.5937 8.27424 18L9.72859 18C9.72859 13.4412 7.57107 11.0187 5.2893 9.72957L5.29213 9.72957Z"
            fill="currentColor"
          />
        </svg>
      </button>
      <button
        type="button"
        class="nmg-nav-btn nm:text-white nm:hover:text-accent"
        aria-label="Next city"
        @click="$emit('next')"
      >
        <svg
          class="nm:w-5"
          viewBox="0 0 18 18"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12.7107 8.27042H0V9.72958H12.9225C10.5758 11.0159 8.29401 13.4384 8.29401 18H9.74835C9.74835 10.0837 17.6668 9.74941 18.0028 9.73808V9.67858V8.27042H17.7148C16.2689 8.18826 9.72858 7.40626 9.72858 0H8.27424C8.27424 4.55879 10.4318 6.98127 12.7135 8.27042H12.7107Z"
            fill="currentColor"
          />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.nmg-panel {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  max-height: 100%;
  pointer-events: auto;
  color: var(--nm-color-paper);
}
@media (max-width: 767px) {
  .nmg-panel { background: var(--nm-color-ink); }
}

.nmg-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  min-height: 2.9rem;
  border-top: 1px solid var(--nm-color-paper);
  border-bottom: 1px solid var(--nm-color-paper);
}
.nmg-location {
  margin: 0;
  padding: 0;
  color: var(--nm-color-paper);
  font-family: inherit;
  letter-spacing: normal;
  text-transform: none;
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 17px;
  font-weight: 600;
  line-height: 1;
}
.nmg-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--nm-color-accent);
}
.nmg-dot.is-inactive { background: var(--nm-color-inactive); }

.nmg-body {
  flex: 0 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 1.35rem 0 1.3rem;
  scrollbar-width: thin;
  scrollbar-color: rgb(255 255 255 / 0.3) transparent;
}
.nmg-body.more-below {
  -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 2.5rem), transparent);
  mask-image: linear-gradient(to bottom, #000 calc(100% - 2.5rem), transparent);
}

.nmg-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 1rem;
}
.nmg-dl {
  margin: 0;
  row-gap: 0.75rem;
}
.nmg-label {
  font-size: 15px;
  line-height: 1.3;
  color: rgb(255 255 255 / 0.55);
}
.nmg-value {
  margin: 0;
  font-size: 15px;
  line-height: 1.3;
  letter-spacing: 0.01em;
}

.nmg-tabs-row {
  align-items: center;
  margin-bottom: 1rem;
}
.nmg-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.nmg-nav {
  flex: none;
  display: flex;
  gap: 0.95rem;
  border-top: 1px solid var(--nm-color-paper);
  padding-top: 1.6rem;
}

.nmg-icon-btn,
.nmg-tab,
.nmg-nav-btn {
  all: unset;
  box-sizing: border-box;
  display: grid;
  place-items: center;
  cursor: pointer;
  color: var(--nm-color-paper);
  font-family: inherit;
}
.nmg-icon-btn {
  flex: none;
  width: 28px;
  height: 28px;
  opacity: 0.85;
  transition: opacity 0.2s, transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.nmg-icon-btn:hover {
  opacity: 1;
}

.nmg-tab {
  min-width: 28px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid rgb(255 255 255 / 0.5);
  font-size: 13px;
  transition: background-color 0.2s, color 0.2s, border-color 0.2s;
}
.nmg-tab:hover {
  border-color: var(--nm-color-paper);
}
.nmg-tab.is-current {
  background: var(--nm-color-paper);
  color: var(--nm-color-ink);
  border-color: var(--nm-color-paper);
}

.nmg-nav-btn {
  height: 3rem;
  color: var(--nm-color-paper);
  transition: color 0.2s, color 0.2s;
}
.nmg-nav-btn:hover {
  color: var(--nm-color-accent);
}

.nmg-icon-btn:focus-visible,
.nmg-tab:focus-visible,
.nmg-nav-btn:focus-visible {
  outline: 1px solid var(--nm-color-accent);
  outline-offset: 2px;
}

.nmg-fade-enter-active,
.nmg-fade-leave-active {
  transition: opacity 0.2s ease;
}
.nmg-fade-enter-from,
.nmg-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .nmg-icon-btn,
  .nmg-tab,
  .nmg-nav-btn {
    transition: none;
  }
}
</style>
