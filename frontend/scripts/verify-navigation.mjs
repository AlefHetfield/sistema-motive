// Menu: cada perfil vê todas as páginas a que tem acesso, e só elas, no computador e no celular.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAV_ITEMS, groupItems, navItemsFor, splitDesktop, splitMobile } from '../src/utils/navigation.js';

const paths = items => items.map(item => item.to);
const everyone = ['/interessados', '/tasks', '/properties-map', '/simulador', '/receipt-generator', '/contract-generator', '/capa-post', '/editor-fotos', '/pdf-editor', '/matriculas', '/settings'];
const EXPECTED = {
  ADM: ['/dashboard', '/clients', '/agenda', ...everyone],
  ASSISTENTE: ['/clients', '/agenda', ...everyone],
  CORRETOR: everyone,
};

for (const [role, expected] of Object.entries(EXPECTED)) {
  for (const notes of [true, false]) {
    const allowed = [...expected, ...(notes ? ['/notes'] : [])].sort();
    const items = navItemsFor(role, { notes });

    test(`${role}, notas ${notes ? 'ligadas' : 'desligadas'}: vê exatamente as páginas do perfil`, () => {
      assert.deepEqual(paths(items).sort(), allowed);
    });

    test(`${role}, notas ${notes ? 'ligadas' : 'desligadas'}: nada some nem se repete no menu do computador`, () => {
      for (const limit of [0, 4, 6, 8, 20]) {
        const { direct, more, account } = splitDesktop(items, limit);
        assert.deepEqual(paths([...direct, ...more, ...account]).sort(), allowed, `limite ${limit}`);
        assert.ok(direct.length <= limit, `limite ${limit}`);
        assert.deepEqual(paths(account), ['/settings']);
        assert.notEqual(more.length, 1, 'um item só não vale um menu');
      }
    });

    test(`${role}, notas ${notes ? 'ligadas' : 'desligadas'}: nada some nem se repete no celular`, () => {
      const { tabs, rest } = splitMobile(items);
      assert.deepEqual(paths([...tabs, ...rest]).sort(), allowed);
      assert.equal(tabs.length, 4);
    });
  }
}

test('perfil desconhecido não vê páginas restritas', () => {
  assert.deepEqual(paths(navItemsFor(undefined, { notes: false })).sort(), [...everyone].sort());
});

test('o menu segue a ordem escolhida, no computador e no celular', () => {
  const order = ['/dashboard', '/clients', '/simulador', '/properties-map', '/agenda', '/tasks', '/interessados'];
  for (const role of Object.keys(EXPECTED)) {
    const items = navItemsFor(role, { notes: false });
    const wanted = order.filter(to => EXPECTED[role].includes(to));
    assert.deepEqual(paths(items).slice(0, wanted.length), wanted, role);
    // Em "Ferramentas" e em "Menu" os grupos não podem desfazer a ordem.
    for (const limit of [0, 2, 4, 6]) {
      const { direct, more } = splitDesktop(items, limit);
      assert.deepEqual(paths([...direct, ...groupItems(more).flatMap(group => group.items)]).slice(0, wanted.length), wanted, `${role}, limite ${limit}`);
    }
    const { tabs, rest } = splitMobile(items);
    assert.deepEqual(paths([...tabs, ...groupItems(rest).flatMap(group => group.items)]).slice(0, wanted.length), wanted, `${role}, celular`);
  }

  const tabs = role => paths(splitMobile(navItemsFor(role, { notes: true })).tabs);
  assert.deepEqual(tabs('ADM'), ['/dashboard', '/clients', '/simulador', '/properties-map']);
  assert.deepEqual(tabs('ASSISTENTE'), ['/clients', '/simulador', '/properties-map', '/agenda']);
  assert.deepEqual(tabs('CORRETOR'), ['/simulador', '/properties-map', '/tasks', '/interessados']);
});

test('grupos mantêm a ordem e não ficam vazios', () => {
  const groups = groupItems(navItemsFor('ADM', { notes: true }));
  assert.deepEqual(groups.map(group => group.label), ['Operação', 'Ferramentas comerciais', 'Documentos', 'Conta']);
  assert.ok(groups.every(group => group.items.length > 0));
});

test('toda página tem nome, ícone e descrição, e a do corretor não cita captação', () => {
  for (const item of NAV_ITEMS) assert.ok(item.label && item.icon && item.description, item.to);
  const properties = navItemsFor('CORRETOR', { notes: true }).find(item => item.to === '/properties-map');
  assert.doesNotMatch(properties.description, /capta/i);
});
