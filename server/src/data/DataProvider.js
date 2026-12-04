/**
 * Interfaz desacoplada de acceso a datos para UrbanTime.
 * Permite reemplazar MockDataProvider por PostgresDataProvider
 * sin modificar rutas ni lógica de IA.
 */
export class DataProvider {
  /**
   * @param {string} _businessId
   * @returns {Promise<object|null>}
   */
  async getBusinessInfo(_businessId) {
    throw new Error('DataProvider.getBusinessInfo() no implementado');
  }

  /**
   * @param {{ businessId: string, serviceId: string, date: string, barberId?: string }} _params
   * @returns {Promise<object>}
   */
  async getAvailability(_params) {
    throw new Error('DataProvider.getAvailability() no implementado');
  }

  /**
   * @param {{ userId: string, businessId: string, serviceId: string, barberId: string, date: string, time: string }} _params
   * @returns {Promise<object>}
   */
  async createAppointment(_params) {
    throw new Error('DataProvider.createAppointment() no implementado');
  }

  /**
   * @param {{ userId: string }} _params
   * @returns {Promise<Array<object>>}
   */
  async listAppointments(_params) {
    throw new Error('DataProvider.listAppointments() no implementado');
  }

  /**
   * @param {{ userId: string, appointmentId: string }} _params
   * @returns {Promise<object>}
   */
  async cancelAppointment(_params) {
    throw new Error('DataProvider.cancelAppointment() no implementado');
  }

  /**
   * @param {{ userId: string, appointmentId: string, newDate: string, newTime: string }} _params
   * @returns {Promise<object>}
   */
  async rescheduleAppointment(_params) {
    throw new Error('DataProvider.rescheduleAppointment() no implementado');
  }

  /**
   * @param {{ businessId: string, periodDays: number }} _params
   * @returns {Promise<object>}
   */
  async getBusinessMetrics(_params) {
    throw new Error('DataProvider.getBusinessMetrics() no implementado');
  }

  /**
   * @param {{ businessId: string, days: number }} _params
   * @returns {Promise<Array<object>>}
   */
  async getInactiveClients(_params) {
    throw new Error('DataProvider.getInactiveClients() no implementado');
  }

  /**
   * Catálogo público de locales (sin datos de clientes).
   * @returns {Promise<Array<object>>}
   */
  async listBusinesses() {
    throw new Error('DataProvider.listBusinesses() no implementado');
  }

  /**
   * Pares cliente-servicio de citas no canceladas del negocio (solo lectura, sin datos personales).
   * @param {{ businessId: string }} _params
   * @returns {Promise<Array<{ clientId: string, serviceId: string, date: string, time: string }>>}
   */
  async getServiceHistory(_params) {
    throw new Error('DataProvider.getServiceHistory() no implementado');
  }
}