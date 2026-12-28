export class Erro extends Error {
  constructor(status, code, message = code) {
    super(message)
    Object.assign(this, { status, code })
  }
}

export const json = (dados, status = 200) => Response.json(dados, { status })
export const emJson = ({ status, code, message }) =>
  json({ code, error_code: code, message, msg: message, statusCode: String(status), error: code }, status)
