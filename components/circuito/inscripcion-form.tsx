"use client"

import { useEffect, useRef, useState, type ComponentProps, type FormEvent } from "react"
import { submitCircuitoRegistration } from "@/app/actions/circuito-registration-public"
import type { RankedCategory } from "@/lib/circuito/fixedCategories"
import {
  categoryTexts,
  selectedOptions,
  toFormErrors,
  toRegistrationInput,
  validateRegistration,
  type CategoryGroup,
  type FormError,
  type RegistrationFormValues,
} from "@/lib/circuito/registration/form"
import { REGISTRATION_NOT_SENT } from "@/lib/circuito/registration/messages"
import { REGISTRATION_LIMITS } from "@/lib/circuito/registration/schema"
import type { RegistrationTarget } from "@/lib/circuito/registration/types"
import { ClubConfirma } from "./inscripcion-confirma"

interface Props {
  target: RegistrationTarget
  categories: (RankedCategory & { id: string })[]
  groups: CategoryGroup[]
}

// Con una sola categoría (pasa en los americanos) ya viene elegida.
const emptyValues = (categories: Props["categories"]): RegistrationFormValues => ({
  playerName: "",
  contactPhone: "",
  selected: categories.length === 1 ? [categories[0].id] : [],
  partners: {},
})

const partnerField = (categoryId: string) => `partner:${categoryId}` as const

/** Formulario y, después de enviarlo, la confirmación en su lugar. */
export function InscripcionForm({ target, categories, groups }: Props) {
  const [values, setValues] = useState(() => emptyValues(categories))
  const [errors, setErrors] = useState<FormError[]>([])
  const [failure, setFailure] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const website = useRef<HTMLInputElement>(null)
  const summary = useRef<HTMLDivElement>(null)
  const done = useRef<HTMLElement>(null)
  const first = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (errors.length > 0) summary.current?.focus()
  }, [errors])
  useEffect(() => {
    if (sent) done.current?.focus()
  }, [sent])

  const set = (change: Partial<RegistrationFormValues>) => setValues((v) => ({ ...v, ...change }))
  const chosen = selectedOptions(values, groups)
  // La pareja de una categoría que se desmarcó ya no se pide.
  const shown = errors.filter((e) => !e.field.startsWith("partner:") || chosen.some((o) => e.field === partnerField(o.id)))
  const messageOf = (field: FormError["field"]) => shown.find((e) => e.field === field)?.message
  const firstCategoryId = groups[0]?.options[0]?.id

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (sending) return
    const input = toRegistrationInput(values, groups)
    const found = toFormErrors(validateRegistration(input, categories), input.entries)
    setFailure(null)
    setErrors(found)
    if (found.length > 0) return

    setSending(true)
    try {
      const result = await submitCircuitoRegistration(target, { ...input, website: website.current?.value ?? "" })
      if (result.ok) return setSent(true)
      const rejected = toFormErrors(result.fieldErrors ?? {}, input.entries)
      if (rejected.length > 0) setErrors(rejected)
      else setFailure(result.error)
    } catch {
      setFailure(REGISTRATION_NOT_SENT)
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <section className="cdp-i-listo" ref={done} tabIndex={-1} aria-labelledby="t-listo">
        <h2 id="t-listo">Inscripción enviada</h2>
        <p className="cdp-i-listo-estado">
          <span className="cdp-i-pendiente">Pendiente</span> <ClubConfirma />
        </p>
        <dl className="cdp-i-resumen">
          <dt>Jugador</dt>
          <dd>{values.playerName.trim()}</dd>
          <dt>Contacto</dt>
          <dd>{values.contactPhone.trim()}</dd>
          {chosen.map((o) => (
            <Fila key={o.id} title="Categoría" text={o.fullName + (o.isDoubles ? `, con ${values.partners[o.id]?.trim()}` : "")} />
          ))}
        </dl>
        <button
          type="button"
          className="cdp-enlace"
          onClick={() => {
            setValues(emptyValues(categories))
            setSent(false)
            requestAnimationFrame(() => first.current?.focus())
          }}
        >
          Anotar a otra persona
        </button>
      </section>
    )
  }

  const categoriesError = messageOf("categories")
  const texts = categoryTexts(target, categories)
  const describedBy = [texts.intro && "a-categorias", categoriesError && "e-categorias"].filter(Boolean).join(" ")
  return (
    // method="post": si se envía antes de que cargue el JavaScript, los datos no
    // terminan en la dirección de la página.
    <form className="cdp-i-form" method="post" noValidate onSubmit={onSubmit} aria-labelledby="titulo" aria-busy={sending}>
      {shown.length > 0 && (
        <div className="cdp-i-errores" ref={summary} role="alert" tabIndex={-1}>
          <p>Falta completar</p>
          <ul>
            {shown.map(({ field, message }) => {
              const id = field === "categories" ? inputId(firstCategoryId ?? "") : fieldId(field)
              return (
                <li key={field}>
                  <a
                    href={`#${id}`}
                    onClick={(e) => {
                      e.preventDefault()
                      document.getElementById(id)?.focus()
                    }}
                  >
                    {message}
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <fieldset>
        <legend>Tus datos</legend>
        <Campo
          ref={first}
          id={fieldId("playerName")}
          label="Nombre y apellido"
          error={messageOf("playerName")}
          type="text"
          autoComplete="name"
          required
          maxLength={REGISTRATION_LIMITS.name}
          value={values.playerName}
          onChange={(e) => set({ playerName: e.target.value })}
        />
        <Campo
          id={fieldId("contactPhone")}
          label="Número de contacto"
          help="Para avisarte día y hora de tus partidos. No se publica."
          error={messageOf("contactPhone")}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          maxLength={REGISTRATION_LIMITS.phone}
          value={values.contactPhone}
          onChange={(e) => set({ contactPhone: e.target.value })}
        />
        {/* Campo trampa contra envíos automáticos: fuera de la vista y del foco. */}
        <div className="cdp-i-trampa" aria-hidden="true">
          <label>
            No completar <input ref={website} type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
      </fieldset>

      <fieldset aria-describedby={describedBy || undefined}>
        <legend>{texts.legend}</legend>
        {texts.intro && (
          <p className="cdp-i-ayuda" id="a-categorias">
            {texts.intro}
          </p>
        )}
        <ErrorDeCampo id="e-categorias" message={categoriesError} />
        {groups.map((group, i) => (
          <div key={group.title} className="cdp-i-modalidad" role="group" aria-labelledby={`g-${i}`}>
            <p id={`g-${i}`}>{group.title}</p>
            <ul>
              {group.options.map((option) => {
                const checked = values.selected.includes(option.id)
                return (
                  <li key={option.id}>
                    <label className="cdp-i-opcion">
                      <input
                        type="checkbox"
                        id={inputId(option.id)}
                        checked={checked}
                        aria-invalid={categoriesError ? true : undefined}
                        onChange={() =>
                          set({
                            selected: checked
                              ? values.selected.filter((id) => id !== option.id)
                              : [...values.selected, option.id],
                          })
                        }
                      />
                      <span>{option.label}</span>
                    </label>
                    {checked && option.isDoubles && (
                      <Campo
                        className="cdp-i-pareja"
                        id={fieldId(partnerField(option.id))}
                        label={`Tu pareja en ${option.fullName}`}
                        error={messageOf(partnerField(option.id))}
                        type="text"
                        autoComplete="off"
                        required
                        maxLength={REGISTRATION_LIMITS.name}
                        value={values.partners[option.id] ?? ""}
                        onChange={(e) => set({ partners: { ...values.partners, [option.id]: e.target.value } })}
                      />
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
        {texts.pairs && <p className="cdp-i-ayuda">{texts.pairs}</p>}
      </fieldset>

      {failure && (
        <div className="cdp-i-errores" role="alert">
          <strong>{failure}</strong>
        </div>
      )}
      <div className="cdp-i-enviar">
        <button type="submit" className="cdp-boton" aria-disabled={sending}>
          Enviar inscripción
        </button>
        <p>La inscripción se paga en el club.</p>
      </div>
    </form>
  )
}

const inputId = (categoryId: string) => `categoria-${categoryId}`
const fieldId = (field: Exclude<FormError["field"], "categories">) =>
  field === "playerName" ? "nombre" : field === "contactPhone" ? "contacto" : `pareja-${field.slice("partner:".length)}`

function Fila({ title, text }: { title: string; text: string }) {
  return (
    <>
      <dt>{title}</dt>
      <dd>{text}</dd>
    </>
  )
}

function ErrorDeCampo({ id, message }: { id: string; message: string | undefined }) {
  return message ? (
    <p id={id} className="cdp-i-error">
      {message}
    </p>
  ) : null
}

function Campo({
  id,
  label,
  help,
  error,
  className = "",
  ...input
}: ComponentProps<"input"> & { id: string; label: string; help?: string; error: string | undefined }) {
  const describedBy = [help && `a-${id}`, error && `e-${id}`].filter(Boolean).join(" ")
  return (
    <div className={`cdp-i-campo ${className}`.trim()}>
      <label htmlFor={id}>{label}</label>
      <input {...input} id={id} aria-invalid={!!error} aria-describedby={describedBy || undefined} />
      {help && (
        <p className="cdp-i-ayuda" id={`a-${id}`}>
          {help}
        </p>
      )}
      <ErrorDeCampo id={`e-${id}`} message={error} />
    </div>
  )
}
