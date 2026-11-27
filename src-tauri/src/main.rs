// Evita abrir una ventana de consola adicional en Windows en compilaciones release; no eliminar.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    zoku_lib::run()
}
