import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'

const root = path.join(import.meta.dirname, '..')
const read = (file) => readFileSync(path.join(root, file), 'utf8')
const character = await import('../src/room/scene/character.js')
const { check } = await import('../src/room/scene/measure.js')

test('the directions explain everything that a character file can have', () => {
  const text = read('src/room/directions.md')
  const { FINISHES, PATTERNS, SHAPES, COMMON_SETTINGS } = character
  const names = [
    ...FINISHES,
    ...PATTERNS,
    ...Object.keys(SHAPES),
    ...Object.values(SHAPES).flatMap(Object.keys),
    ...COMMON_SETTINGS,
  ]
  assert.deepEqual(
    names.filter((name) => !text.includes(`\`${name}\``) && !text.includes(`"${name}"`)),
    [],
  )
})

const FILES = {
  jolly: 'src/room/scene/characters/jolly.json',
  fox: 'src/room/scene/characters/fox.json',
  cat: 'tests/characters/cat.json',
  dog: 'tests/characters/dog.json',
  wizard: 'tests/characters/wizard.json',
}
for (const [name, where] of Object.entries(FILES)) {
  const file = () => JSON.parse(read(where))

  test(`${name}: nothing is wrong with it, and nothing looks wrong`, () => {
    const { problems, warnings } = check(file())
    assert.deepEqual([...problems, ...warnings], [])
  })

  test(`${name}: a tidied copy is the same character`, () => {
    const first = character.readCharacter(file()).character
    const copy = JSON.parse(JSON.stringify(character.toFile(first)))
    assert.deepEqual(character.readCharacter(copy), { character: first, problems: [] })
  })
}

test('a part that floats is found', () => {
  const file = JSON.parse(read('src/room/scene/characters/fox.json'))
  const part = file.parts.find(({ name }) => name.includes('ear'))
  part.at = [0.6, 1.3, 0]
  const { problems } = check(file)
  assert.ok(
    problems.some((problem) => /touches nothing/.test(problem)),
    problems.join('\n'),
  )
})

test('what is not a character is refused', () => {
  for (const raw of [null, [], 'text', {}, { format: 'something-else/1' }]) {
    assert.ok(character.readCharacter(raw).problems.length > 0, JSON.stringify(raw))
  }
})
